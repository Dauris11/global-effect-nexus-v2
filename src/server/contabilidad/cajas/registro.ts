import type { PoolClient } from "pg";

import {
  claveDenominacion,
  normalizarDesglose,
  redondear,
  totalContado,
  type ErrorCaja,
} from "@/lib/contabilidad/cajas";
import { formatearNumeroComprobante } from "@/lib/contabilidad/comprobantes-rd";
import { esFechaIso, esUuid } from "@/lib/contabilidad/formato";
import { ErrorCodigosTransaccion } from "@/server/contabilidad/codigos-transaccion/asiento";
import { fijarAccion } from "../bitacora";

/**
 * El registro de caja, dentro de una transacción ya abierta.
 *
 * Lo usan las acciones del portal y la sincronización de la app de Windows: si cada una tuviera su copia, un gasto
 * anotado sin internet acabaría con reglas distintas. No comprueba permisos ni refresca pantallas: eso es de quien llama.
 */

type Conteo = { denominacion: number; cantidad: number };

export class Rechazo extends Error {
  constructor(readonly clave: ErrorCaja) {
    super(clave);
  }
}

/** Lo que falló, como la clave que la pantalla traduce. Lo que no se reconoce queda como "error" y se anota. */
export function claveDeErrorCaja(error: unknown): ErrorCaja {
  if (error instanceof Rechazo) return error.clave;
  // Un código de transacción sin cuenta (p. ej. el sobrante de caja, que el catálogo no trae) detiene el asiento.
  if (error instanceof ErrorCodigosTransaccion) return "codigo_sin_cuenta";
  const mensaje = error instanceof Error ? error.message : String(error);
  if (mensaje.includes("período contable está cerrado")) return "periodo_cerrado";
  if (mensaje.includes("caja_codigo_key") || mensaje.includes("idx_caja_codigo_activo")) return "codigo_repetido";
  console.error("[cajas]", error);
  return "error";
}

type CajaBloqueada = {
  id: string;
  nombre: string;
  tipo: "caja_chica" | "caja";
  moneda: "DOP" | "USD";
  fondo_fijo: string;
  saldo_actual: string;
  umbral_adjunto: string;
  estado: string;
  abierta: boolean;
  desglose_configurado: boolean;
  supervisor_id: string | null;
  cuenta_id: string | null;
};

/** Bloquea la fila: dos gastos simultáneos no pueden gastar el mismo efectivo. */
export async function bloquearCaja(
  cliente: PoolClient,
  cajaId: string,
): Promise<CajaBloqueada & { cuenta_id: string }> {
  const { rows } = await cliente.query<CajaBloqueada>(
    `SELECT id, nombre, tipo, moneda, fondo_fijo, saldo_actual, umbral_adjunto, estado,
            COALESCE(abierta, true) AS abierta, desglose_configurado, supervisor_id,
            COALESCE(cuenta_contable_id,
                     (SELECT cuenta_id FROM contabilidad.codigo_transaccion
                       WHERE codigo = 'CAJ_CAJA_CHICA')) AS cuenta_id
       FROM contabilidad.caja WHERE id = $1 AND eliminada_en IS NULL FOR UPDATE`,
    [cajaId],
  );
  const caja = rows[0];
  if (!caja) throw new Rechazo("no_encontrada");
  if (caja.estado !== "activa") throw new Rechazo("inactiva");
  if (!caja.cuenta_id) throw new Rechazo("sin_cuenta_contable");
  return { ...caja, cuenta_id: caja.cuenta_id };
}

export type DatosGasto = {
  cajaId: string;
  fecha: string;
  monto: number;
  concepto: string;
  entregadoA: string;
  /** Con factura se escribe su número; sin ella, el servidor toma el siguiente B11. */
  facturaConComprobante: boolean;
  comprobanteManual: string;
  categoriaId: string | null;
  desglose: Conteo[];
};

export function errorDeGasto(d: DatosGasto): ErrorCaja | null {
  if (!esUuid(d.cajaId) || !esFechaIso(d.fecha) || !(d.monto > 0) || d.concepto.length < 2) return "datos_invalidos";
  if (d.entregadoA.length < 2) return "entregado_requerido";
  if (d.facturaConComprobante && !d.comprobanteManual) return "comprobante_requerido";
  return null;
}

/** Salida de caja chica con su comprobante. No genera asiento: se hace al reponer. */
export async function registrarGastoEn(
  cliente: PoolClient,
  usuarioId: string,
  datos: DatosGasto & { adjuntoRuta?: string | null },
): Promise<string> {
  const { cajaId, fecha, monto, concepto, entregadoA, facturaConComprobante, comprobanteManual, categoriaId, desglose } = datos;
  const ruta = datos.adjuntoRuta ?? null;
  const invalido = errorDeGasto(datos);
  if (invalido) throw new Rechazo(invalido);

    const caja = await bloquearCaja(cliente, cajaId);
    if (!caja.desglose_configurado) throw new Rechazo("desglose_requerido");
    if (Number(caja.saldo_actual) < monto) throw new Rechazo("saldo_insuficiente");

    // Validar que el desglose del efectivo utilizado coincida exactamente con el monto
    // y que ninguna denominación exceda la cantidad física disponible en caja.
    const desgloseLimpio = normalizarDesglose(caja.moneda, desglose);
    const totalDesglose = redondear(totalContado(desgloseLimpio));
    if (desgloseLimpio.length === 0 || Math.abs(totalDesglose - monto) > 0.005) {
      throw new Rechazo("desglose_no_coincide");
    }

    const { rows: stockFilas } = await cliente.query<{
      denominacion: number;
      cantidad: number;
    }>(
      `SELECT denominacion::float8 AS denominacion, cantidad::int AS cantidad
         FROM contabilidad.caja_desglose
        WHERE caja_id = $1
        FOR UPDATE`,
      [cajaId],
    );
    const disponiblePorClave = new Map<number, number>();
    for (const fila of stockFilas) {
      disponiblePorClave.set(
        claveDenominacion(fila.denominacion),
        Math.max(0, Math.trunc(Number(fila.cantidad) || 0)),
      );
    }

    for (const item of desgloseLimpio) {
      const disponible = disponiblePorClave.get(claveDenominacion(item.denominacion)) ?? 0;
      if (item.cantidad > disponible) {
        throw new Rechazo("denominacion_insuficiente");
      }
    }

    // Resolver comprobante: manual si es factura con comprobante, o siguiente B11 vigente.
    let comprobanteNumero = comprobanteManual;
    let comprobanteSecuenciaId: string | null = null;

    if (!facturaConComprobante) {
      const { rows: [seq] } = await cliente.query<{
        id: string;
        desde: string;
        cantidad: number;
        usados: number;
      }>(
        `SELECT id, desde::text AS desde, cantidad::int AS cantidad, usados::int AS usados
           FROM contabilidad.comprobante_secuencia
          WHERE tipo = 'B11'
            AND vigente IS NOT FALSE
            AND usados < cantidad
          ORDER BY desde ASC, creado_en ASC
          LIMIT 1
          FOR UPDATE`,
      );
      if (!seq) throw new Rechazo("sin_comprobante_vigente");

      comprobanteSecuenciaId = seq.id;
      comprobanteNumero = formatearNumeroComprobante("B11", Number(seq.desde) + seq.usados);

      await cliente.query(
        `UPDATE contabilidad.comprobante_secuencia
            SET usados = usados + 1,
                actualizado_por = $2,
                actualizado_en = now()
          WHERE id = $1`,
        [seq.id, usuarioId],
      );
    }

    let cuentaGasto: string | null = null;
    if (categoriaId && esUuid(categoriaId)) {
      const { rows: ccRows } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.cuenta_contable
          WHERE id = $1 AND activa = true AND admite_movimiento = true`,
        [categoriaId],
      );
      if (ccRows[0]) {
        cuentaGasto = ccRows[0].id;
      } else {
        const { rows } = await cliente.query<{ cuenta_id: string | null }>(
          `SELECT cuenta_id FROM contabilidad.categoria WHERE id = $1 AND activa`,
          [categoriaId],
        );
        cuentaGasto = rows[0]?.cuenta_id ?? null;
      }
    }

    // La salida NO genera asiento contable: el asiento se realiza al momento
    // de la reposición agrupando los gastos por su cuenta_gasto_id.
    await fijarAccion(cliente, "crear");
    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO contabilidad.caja_movimiento
         (numero, caja_id, fecha, periodo_id, tipo, monto, concepto, entregado_a,
          factura_con_comprobante, comprobante_numero, comprobante_secuencia_id,
          cuenta_gasto_id, desglose, adjunto_ruta, estado, creado_por)
       VALUES (contabilidad.siguiente_numero('CJ'), $1, $2, contabilidad.periodo_para($2::date),
               'gasto', $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, 'pendiente', $12)
       RETURNING id`,
      [
        cajaId,
        fecha,
        monto,
        concepto,
        entregadoA,
        facturaConComprobante,
        comprobanteNumero,
        comprobanteSecuenciaId,
        cuentaGasto,
        JSON.stringify(desgloseLimpio),
        ruta,
        usuarioId,
      ],
    );
    const movimientoId = rows[0].id;

    await cliente.query(
      `UPDATE contabilidad.caja SET saldo_actual = saldo_actual - $1 WHERE id = $2`,
      [monto, cajaId],
    );

    for (const item of desgloseLimpio) {
      const resUpdate = await cliente.query(
        `UPDATE contabilidad.caja_desglose
            SET cantidad = cantidad - $3,
                actualizado_en = now()
          WHERE caja_id = $1 AND denominacion = $2 AND cantidad >= $3`,
        [cajaId, item.denominacion, item.cantidad],
      );
      if (resUpdate.rowCount !== 1) {
        throw new Rechazo("denominacion_insuficiente");
      }
    }

    return movimientoId;
}

export type DatosIngreso = {
  cajaId: string;
  cuentaIngresoId: string;
  concepto: string;
  monto: number;
  fecha: string;
  desglose: Conteo[];
};

/** Ingreso de caja general, con su asiento (caja contra «Tipo de ingreso»). */
export async function registrarIngresoEn(cliente: PoolClient, usuarioId: string, datos: DatosIngreso): Promise<string> {
  const concepto = datos.concepto.trim().slice(0, 200);
  const monto = redondear(Number(datos.monto));

  if (
    !esUuid(datos.cajaId) ||
    !esUuid(datos.cuentaIngresoId) ||
    !esFechaIso(datos.fecha) ||
    concepto.length < 2 ||
    !(monto > 0) ||
    !Array.isArray(datos.desglose)
  ) {
    throw new Rechazo("datos_invalidos");
  }

    const caja = await bloquearCaja(cliente, datos.cajaId);
    if (caja.tipo !== "caja") throw new Rechazo("datos_invalidos");
    if (!caja.abierta) throw new Rechazo("caja_cerrada");

    const { rows: [cuentaIngreso] } = await cliente.query<{ id: string }>(
      `SELECT id
         FROM contabilidad.cuenta_contable
        WHERE id = $1
          AND activa = true
          AND admite_movimiento = true
          AND agregar_a_caja_ingreso = true`,
      [datos.cuentaIngresoId],
    );
    if (!cuentaIngreso) throw new Rechazo("cuenta_no_permitida");

    const desgloseLimpio = normalizarDesglose(caja.moneda, datos.desglose);
    const totalDesglose = redondear(totalContado(desgloseLimpio));
    if (desgloseLimpio.length === 0 || Math.abs(totalDesglose - monto) > 0.005) {
      throw new Rechazo("desglose_no_coincide");
    }

    let montoDop = monto;
    if (caja.moneda === "USD") {
      const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
        `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
        [datos.fecha],
      );
      if (!tasaRow?.tasa) throw new Rechazo("datos_invalidos");
      montoDop = redondear(monto * Number(tasaRow.tasa));
    }

    await fijarAccion(cliente, "crear");
    const { rows: [movRow] } = await cliente.query<{ id: string; numero: number }>(
      `INSERT INTO contabilidad.caja_movimiento
         (numero, caja_id, fecha, periodo_id, tipo, monto, concepto,
          cuenta_contrapartida_id, desglose, estado, creado_por)
       VALUES (
         contabilidad.siguiente_numero('CJ'),
         $1, $2::date, contabilidad.periodo_para($2::date),
         'ingreso', $3::numeric, $4, $5, $6::jsonb, 'pendiente', $7
       )
       RETURNING id, numero::int AS numero`,
      [
        datos.cajaId,
        datos.fecha,
        monto.toFixed(2),
        concepto,
        cuentaIngreso.id,
        JSON.stringify(desgloseLimpio),
        usuarioId,
      ],
    );

    for (const item of desgloseLimpio) {
      await cliente.query(
        `INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad, actualizado_en)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (caja_id, denominacion)
         DO UPDATE SET cantidad = contabilidad.caja_desglose.cantidad + EXCLUDED.cantidad,
                       actualizado_en = now()`,
        [datos.cajaId, item.denominacion, item.tipo, item.cantidad],
      );
    }

    await cliente.query(
      `UPDATE contabilidad.caja
          SET saldo_actual = saldo_actual + $2::numeric,
              desglose_configurado = true
        WHERE id = $1`,
      [datos.cajaId, monto.toFixed(2)],
    );

    // Asiento contable automático: Débito Caja / Crédito Tipo de ingreso
    const lineas = [
      { cuenta_id: caja.cuenta_id, debe: montoDop, descripcion: concepto },
      { cuenta_id: cuentaIngreso.id, haber: montoDop, descripcion: concepto },
    ];
    await cliente.query(
      `SELECT contabilidad.crear_asiento(
         $1::date, $2, 'automatico', 'caja_movimiento', $3::uuid, $4::jsonb
       )`,
      [
        datos.fecha,
        `Ingreso ${caja.nombre} · ${concepto}`.slice(0, 200),
        movRow.id,
        JSON.stringify(lineas),
      ],
    );

    return movRow.id;
}

export type DatosEgreso = {
  cajaId: string;
  cuentaEgresoId: string;
  concepto: string;
  monto: number;
  fecha: string;
  desglose: Conteo[];
};

/** Egreso de caja general, con su asiento («Tipo de egreso» contra caja). */
export async function registrarEgresoEn(cliente: PoolClient, usuarioId: string, datos: DatosEgreso): Promise<string> {
  const concepto = datos.concepto.trim().slice(0, 200);
  const monto = redondear(Number(datos.monto));

  if (
    !esUuid(datos.cajaId) ||
    !esUuid(datos.cuentaEgresoId) ||
    !esFechaIso(datos.fecha) ||
    concepto.length < 2 ||
    !(monto > 0) ||
    !Array.isArray(datos.desglose)
  ) {
    throw new Rechazo("datos_invalidos");
  }

    const caja = await bloquearCaja(cliente, datos.cajaId);
    if (caja.tipo !== "caja") throw new Rechazo("datos_invalidos");
    if (!caja.abierta) throw new Rechazo("caja_cerrada");
    if (redondear(Number(caja.saldo_actual)) < monto) {
      throw new Rechazo("saldo_insuficiente");
    }

    const { rows: [cuentaEgreso] } = await cliente.query<{ id: string }>(
      `SELECT id
         FROM contabilidad.cuenta_contable
        WHERE id = $1
          AND activa = true
          AND admite_movimiento = true
          AND agregar_a_caja_egreso = true`,
      [datos.cuentaEgresoId],
    );
    if (!cuentaEgreso) throw new Rechazo("cuenta_no_permitida");

    const desgloseLimpio = normalizarDesglose(caja.moneda, datos.desglose);
    const totalDesglose = redondear(totalContado(desgloseLimpio));
    if (desgloseLimpio.length === 0 || Math.abs(totalDesglose - monto) > 0.005) {
      throw new Rechazo("desglose_no_coincide");
    }

    const { rows: stockFilas } = await cliente.query<{
      denominacion: number;
      cantidad: number;
    }>(
      `SELECT denominacion::float8 AS denominacion, cantidad::int AS cantidad
         FROM contabilidad.caja_desglose
        WHERE caja_id = $1
        FOR UPDATE`,
      [datos.cajaId],
    );
    const disponiblePorClave = new Map<number, number>();
    for (const fila of stockFilas) {
      disponiblePorClave.set(
        claveDenominacion(fila.denominacion),
        Math.max(0, Math.trunc(Number(fila.cantidad) || 0)),
      );
    }

    for (const item of desgloseLimpio) {
      const disponible = disponiblePorClave.get(claveDenominacion(item.denominacion)) ?? 0;
      if (item.cantidad > disponible) {
        throw new Rechazo("denominacion_insuficiente");
      }
    }

    let montoDop = monto;
    if (caja.moneda === "USD") {
      const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
        `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
        [datos.fecha],
      );
      if (!tasaRow?.tasa) throw new Rechazo("datos_invalidos");
      montoDop = redondear(monto * Number(tasaRow.tasa));
    }

    await fijarAccion(cliente, "crear");
    const { rows: [movRow] } = await cliente.query<{ id: string; numero: number }>(
      `INSERT INTO contabilidad.caja_movimiento
         (numero, caja_id, fecha, periodo_id, tipo, monto, concepto,
          cuenta_contrapartida_id, desglose, estado, creado_por)
       VALUES (
         contabilidad.siguiente_numero('CJ'),
         $1, $2::date, contabilidad.periodo_para($2::date),
         'egreso', $3::numeric, $4, $5, $6::jsonb, 'pendiente', $7
       )
       RETURNING id, numero::int AS numero`,
      [
        datos.cajaId,
        datos.fecha,
        monto.toFixed(2),
        concepto,
        cuentaEgreso.id,
        JSON.stringify(desgloseLimpio),
        usuarioId,
      ],
    );

    for (const item of desgloseLimpio) {
      await cliente.query(
        `UPDATE contabilidad.caja_desglose
            SET cantidad = cantidad - $3,
                actualizado_en = now()
          WHERE caja_id = $1 AND denominacion = $2`,
        [datos.cajaId, item.denominacion, item.cantidad],
      );
    }

    await cliente.query(
      `UPDATE contabilidad.caja
          SET saldo_actual = saldo_actual - $2::numeric
        WHERE id = $1`,
      [datos.cajaId, monto.toFixed(2)],
    );

    // Asiento contable automático: Débito Tipo de egreso / Crédito Caja
    const lineas = [
      { cuenta_id: cuentaEgreso.id, debe: montoDop, descripcion: concepto },
      { cuenta_id: caja.cuenta_id, haber: montoDop, descripcion: concepto },
    ];
    await cliente.query(
      `SELECT contabilidad.crear_asiento(
         $1::date, $2, 'automatico', 'caja_movimiento', $3::uuid, $4::jsonb
       )`,
      [
        datos.fecha,
        `Egreso ${caja.nombre} · ${concepto}`.slice(0, 200),
        movRow.id,
        JSON.stringify(lineas),
      ],
    );

    return movRow.id;
}
