"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { requerirPermiso } from "@/lib/auth";
import { enTransaccionComo } from "@/lib/db";
import {
  JUSTIFICACION_MINIMA,
  UMBRAL_ALERTA_DIFERENCIA,
  claveDenominacion,
  denominacionesDe,
  normalizarDesglose,
  redondear,
  totalContado,
  type ErrorCaja,
  type ResultadoCaja,
} from "@/lib/contabilidad/cajas";
import { formatearNumeroComprobante } from "@/lib/contabilidad/comprobantes-rd";
import { MAXIMO_ADJUNTO, TIPOS_ADJUNTO, esFechaIso, esUuid } from "@/lib/contabilidad/formato";
import { claveDia } from "@/lib/fechas";
import { subirContable } from "@/lib/supabase/almacen";
import { construirLineasPorCodigo, ErrorCodigosTransaccion } from "@/server/contabilidad/codigos-transaccion/asiento";
import { fijarAccion } from "../bitacora";
import {
  aJsonDeAsiento,
  CODIGOS_DIFERENCIA_CAJA_GENERAL,
  cuentaDeCajaPorDefecto,
  lineasDeGastoCaja,
  partidasDeArqueo,
} from "./asiento";
import { contextoDe, otrosConPermiso } from "../sesion";

/**
 * Acciones del cuadre de caja chica de fondo fijo (imprest).
 *
 * Reglas que sostienen el cuadre:
 *   · Cada gasto con comprobante se contabiliza al momento (gasto contra la
 *     cuenta de la caja) y queda "pendiente" de reposición.
 *   · Un vale es dinero fuera de la caja sin comprobante todavía: no tiene
 *     asiento hasta que se liquida.
 *   · La reposición sale del banco por lo gastado (caja contra banco) y marca
 *     repuestos los gastos pendientes; nunca deja la caja por encima del fondo.
 *   · El arqueo lo registra quien cuenta y lo aprueba otra persona; al
 *     aprobarse, la diferencia va a faltante o sobrante de caja con su asiento.
 *
 * Los errores vuelven como clave (`ErrorCaja`) para que la pantalla los diga
 * en el idioma de quien la usa.
 */

class Rechazo extends Error {
  constructor(readonly clave: ErrorCaja) {
    super(clave);
  }
}

function fallo(error: unknown): ResultadoCaja {
  if (error instanceof Rechazo) return { exito: false, error: error.clave };
  // Un código de transacción sin cuenta (p. ej. el sobrante de caja, que el
  // catálogo no trae) detiene el asiento; «Asiento» dice cuál falta.
  if (error instanceof ErrorCodigosTransaccion) return { exito: false, error: "codigo_sin_cuenta" };
  const mensaje = error instanceof Error ? error.message : String(error);
  if (mensaje.includes("período contable está cerrado")) return { exito: false, error: "periodo_cerrado" };
  if (mensaje.includes("caja_codigo_key") || mensaje.includes("idx_caja_codigo_activo")) {
    return { exito: false, error: "codigo_repetido" };
  }
  console.error("[cajas]", error);
  return { exito: false, error: "error" };
}

function refrescar(): void {
  revalidatePath("/[locale]/contabilidad/cajas", "layout");
  revalidatePath("/[locale]/portal/contabilidad", "page");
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
async function bloquearCaja(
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

const texto = (datos: FormData, campo: string, maximo = 200): string =>
  String(datos.get(campo) ?? "").trim().slice(0, maximo);

// ---------------------------------------------------------------------------
// Alta de caja
// ---------------------------------------------------------------------------

/**
 * Contabiliza la apertura, aumento o disminución del fondo de una caja contra
 * su banco de origen (asiento contable + movimiento bancario).
 *   · delta > 0 (apertura o aumento): DEBE Caja / HABER Banco, débito en banco.
 *   · delta < 0 (disminución): DEBE Banco / HABER Caja, depósito en banco.
 */
async function contabilizarFondoCaja(
  cliente: PoolClient,
  params: {
    cajaId: string;
    nombreCaja: string;
    cuentaCajaId: string;
    cuentaBancariaId: string;
    moneda: "DOP" | "USD";
    delta: number;
    concepto: string;
    usuarioId: string;
  },
): Promise<void> {
  const { rows: [banco] } = await cliente.query<{
    id: string;
    moneda: "DOP" | "USD";
    cuenta_contable_id: string;
  }>(
    `SELECT id, moneda, cuenta_contable_id
       FROM contabilidad.cuenta_bancaria
      WHERE id = $1 AND estado = 'activa'
      FOR UPDATE`,
    [params.cuentaBancariaId],
  );
  if (!banco) throw new Rechazo("datos_invalidos");
  if (banco.moneda !== params.moneda) throw new Rechazo("moneda_distinta");

  const fecha = claveDia();
  const montoAbs = redondear(Math.abs(params.delta));
  let tasa: number | null = null;
  let montoDop = montoAbs;

  if (params.moneda === "USD") {
    const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
      `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
      [fecha],
    );
    if (!tasaRow?.tasa) throw new Rechazo("datos_invalidos");
    tasa = Number(tasaRow.tasa);
    montoDop = redondear(montoAbs * tasa);
  }

  const aumento = params.delta > 0;
  const lineas = aumento
    ? [
        { cuenta_id: params.cuentaCajaId, debe: montoDop, descripcion: params.concepto },
        { cuenta_id: banco.cuenta_contable_id, haber: montoDop, descripcion: params.concepto },
      ]
    : [
        { cuenta_id: banco.cuenta_contable_id, debe: montoDop, descripcion: params.concepto },
        { cuenta_id: params.cuentaCajaId, haber: montoDop, descripcion: params.concepto },
      ];

  await cliente.query(
    `SELECT contabilidad.crear_asiento(
       $1::date, $2, 'automatico', 'caja', $3::uuid, $4::jsonb
     )`,
    [fecha, params.concepto.slice(0, 200), params.cajaId, JSON.stringify(lineas)],
  );

  await cliente.query(
    `INSERT INTO contabilidad.movimiento_bancario
       (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
        concepto, origen_tabla, origen_id, creado_por)
     VALUES (
       contabilidad.siguiente_numero('MB'),
       $1,
       contabilidad.periodo_para($2::date),
       $2::date,
       $3,
       $4::numeric,
       $5,
       $6::numeric,
       $7::numeric,
       $8,
       'caja',
       $9::uuid,
       $10::uuid
     )`,
    [
      banco.id,
      fecha,
      aumento ? "debito" : "deposito",
      montoAbs.toFixed(2),
      params.moneda,
      tasa,
      montoDop.toFixed(2),
      params.concepto.slice(0, 200),
      params.cajaId,
      params.usuarioId,
    ],
  );
}

export async function crearCajaAction(datos: {
  numero: string;
  responsableId: string;
  supervisorId: string;
  tipo: "caja_chica" | "caja";
  moneda: "DOP" | "USD";
  fondo?: number;
  cuentaContableId: string;
  cuentaBancariaId?: string | null;
  desgloseInicial?: { denominacion: number; cantidad: number }[];
  confirmarDesgloseInicial?: boolean;
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.configurar");

  const numeroLimpio = datos.numero.trim().toUpperCase().slice(0, 30);
  const esCajaGeneral = datos.tipo === "caja";

  if (
    !numeroLimpio ||
    !esUuid(datos.responsableId) ||
    !esUuid(datos.supervisorId) ||
    !esUuid(datos.cuentaContableId) ||
    (datos.tipo !== "caja_chica" && datos.tipo !== "caja") ||
    !["DOP", "USD"].includes(datos.moneda)
  ) {
    return { exito: false, error: "datos_invalidos" };
  }

  if (!esCajaGeneral) {
    if (!datos.cuentaBancariaId || !esUuid(datos.cuentaBancariaId) || !(Number(datos.fondo) > 0)) {
      return { exito: false, error: "datos_invalidos" };
    }
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [cuentaRow] } = await cliente.query<{ id: string }>(
        `SELECT id
           FROM contabilidad.cuenta_contable
          WHERE id = $1 AND activa = true AND admite_movimiento = true`,
        [datos.cuentaContableId],
      );
      if (!cuentaRow) throw new Rechazo("sin_cuenta_contable");

      const nombreGenerado =
        datos.tipo === "caja_chica" ? `Caja chica #${numeroLimpio}` : `Caja #${numeroLimpio}`;
      const departamentoGenerado = datos.tipo === "caja_chica" ? "Caja chica" : "Caja";

      if (esCajaGeneral) {
        // Únicamente el supervisor asignado puede cargar el desglose inicial al crear.
        // Si la crea alguien distinto (o sin desglose inicial), queda en 0.00 hasta que el supervisor la abra.
        const esSupervisorCreador = datos.supervisorId === usuario.id;
        const tieneDesglose =
          esSupervisorCreador &&
          Boolean(datos.confirmarDesgloseInicial || (datos.desgloseInicial && datos.desgloseInicial.length > 0));
        const desgloseLimpio = tieneDesglose
          ? normalizarDesglose(datos.moneda, datos.desgloseInicial ?? [])
          : [];
        const saldoInicial = tieneDesglose ? redondear(totalContado(desgloseLimpio)) : 0;

        await fijarAccion(cliente, "crear");
        const { rows } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.caja
             (codigo, nombre, departamento, tipo, responsable_id, supervisor_id, moneda,
              fondo_fijo, saldo_actual, umbral_adjunto, cuenta_contable_id, cuenta_bancaria_id,
              desglose_configurado, abierta, creado_por)
           VALUES ($1, $2, $3, 'caja', $4, $5, $6, $7, $7, 0, $8, NULL, $9, $10, $11)
           RETURNING id`,
          [
            numeroLimpio,
            nombreGenerado.slice(0, 120),
            departamentoGenerado,
            datos.responsableId,
            datos.supervisorId,
            datos.moneda,
            saldoInicial,
            cuentaRow.id,
            tieneDesglose,
            tieneDesglose,
            usuario.id,
          ],
        );
        const cajaId = rows[0].id;

        for (const item of desgloseLimpio) {
          await cliente.query(
            `INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad)
             VALUES ($1, $2, $3, $4)`,
            [cajaId, item.denominacion, item.tipo, item.cantidad],
          );
        }

        return cajaId;
      }

      const fondoRedondeado = redondear(Number(datos.fondo));
      const cuentaBancariaId = datos.cuentaBancariaId as string;

      await fijarAccion(cliente, "crear");
      const { rows } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.caja
           (codigo, nombre, departamento, tipo, responsable_id, supervisor_id, moneda,
            fondo_fijo, saldo_actual, umbral_adjunto, cuenta_contable_id, cuenta_bancaria_id,
            creado_por)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10, $11, $12)
         RETURNING id`,
        [
          numeroLimpio,
          nombreGenerado.slice(0, 120),
          departamentoGenerado,
          datos.tipo,
          datos.responsableId,
          datos.supervisorId,
          datos.moneda,
          fondoRedondeado,
          500,
          cuentaRow.id,
          cuentaBancariaId,
          usuario.id,
        ],
      );
      const cajaId = rows[0].id;

      await contabilizarFondoCaja(cliente, {
        cajaId,
        nombreCaja: nombreGenerado,
        cuentaCajaId: cuentaRow.id,
        cuentaBancariaId,
        moneda: datos.moneda,
        delta: fondoRedondeado,
        concepto: `Apertura ${nombreGenerado}`,
        usuarioId: usuario.id,
      });

      return cajaId;
    });
    refrescar();
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Configura una caja existente. Exclusivo del usuario configurado como supervisor.
 * Permite cambiar número, responsable, supervisor, moneda, banco y fondo (nunca
 * el tipo). Si el fondo aumenta o disminuye, contabiliza el asiento correspondiente
 * contra la cuenta bancaria elegida.
 */
export async function actualizarCajaAction(datos: {
  cajaId: string;
  numero: string;
  responsableId: string;
  supervisorId: string;
  moneda: "DOP" | "USD";
  fondo: number;
  cuentaBancariaId?: string | null;
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  const numeroLimpio = datos.numero.trim().toUpperCase().slice(0, 30);

  if (
    !esUuid(datos.cajaId) ||
    !numeroLimpio ||
    !esUuid(datos.responsableId) ||
    !esUuid(datos.supervisorId) ||
    !Number.isFinite(datos.fondo) ||
    datos.fondo < 0 ||
    !["DOP", "USD"].includes(datos.moneda)
  ) {
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows } = await cliente.query<{
        id: string;
        tipo: "caja_chica" | "caja";
        supervisor_id: string | null;
        moneda: "DOP" | "USD";
        fondo_fijo: string;
        saldo_actual: string;
        cuenta_contable_id: string | null;
        cuenta_bancaria_id: string | null;
      }>(
        `SELECT id, tipo, supervisor_id, moneda, fondo_fijo, saldo_actual,
                cuenta_contable_id, cuenta_bancaria_id
           FROM contabilidad.caja
          WHERE id = $1 AND eliminada_en IS NULL
          FOR UPDATE`,
        [datos.cajaId],
      );
      const caja = rows[0];
      if (!caja) throw new Rechazo("no_encontrada");
      if (caja.supervisor_id !== usuario.id) throw new Rechazo("solo_supervisor");

      const nombreGenerado =
        caja.tipo === "caja_chica" ? `Caja chica #${numeroLimpio}` : `Caja #${numeroLimpio}`;

      if (caja.tipo === "caja") {
        await fijarAccion(cliente, "editar");
        await cliente.query(
          `UPDATE contabilidad.caja
              SET codigo = $2,
                  nombre = $3,
                  responsable_id = $4,
                  supervisor_id = $5,
                  moneda = $6,
                  cuenta_bancaria_id = NULL
            WHERE id = $1`,
          [
            datos.cajaId,
            numeroLimpio,
            nombreGenerado.slice(0, 120),
            datos.responsableId,
            datos.supervisorId,
            datos.moneda,
          ],
        );
        return;
      }

      if (!(datos.fondo > 0)) throw new Rechazo("datos_invalidos");

      const fondoAnterior = redondear(Number(caja.fondo_fijo));
      const fondoNuevo = redondear(datos.fondo);
      const deltaFondo = redondear(fondoNuevo - fondoAnterior);
      const saldoActual = redondear(Number(caja.saldo_actual));

      if (deltaFondo < 0 && saldoActual < Math.abs(deltaFondo)) {
        throw new Rechazo("saldo_insuficiente");
      }

      const saldoNuevo = Math.max(0, redondear(saldoActual + deltaFondo));
      const bancoId =
        datos.cuentaBancariaId && esUuid(datos.cuentaBancariaId)
          ? datos.cuentaBancariaId
          : caja.cuenta_bancaria_id;

      await fijarAccion(cliente, "editar");
      await cliente.query(
        `UPDATE contabilidad.caja
            SET codigo = $2,
                nombre = $3,
                responsable_id = $4,
                supervisor_id = $5,
                moneda = $6,
                fondo_fijo = $7,
                saldo_actual = $8,
                cuenta_bancaria_id = $9
          WHERE id = $1`,
        [
          datos.cajaId,
          numeroLimpio,
          nombreGenerado.slice(0, 120),
          datos.responsableId,
          datos.supervisorId,
          datos.moneda,
          fondoNuevo,
          saldoNuevo,
          bancoId,
        ],
      );

      if (Math.abs(deltaFondo) > 0.005) {
        const cuentaCajaId = caja.cuenta_contable_id ?? (await cuentaDeCajaPorDefecto(cliente));
        if (!cuentaCajaId) throw new Rechazo("sin_cuenta_contable");
        if (!bancoId) throw new Rechazo("datos_invalidos");

        await contabilizarFondoCaja(cliente, {
          cajaId: datos.cajaId,
          nombreCaja: nombreGenerado,
          cuentaCajaId,
          cuentaBancariaId: bancoId,
          moneda: datos.moneda,
          delta: deltaFondo,
          concepto:
            deltaFondo > 0
              ? `Aumento de fondo · ${nombreGenerado}`
              : `Disminución de fondo · ${nombreGenerado}`,
          usuarioId: usuario.id,
        });
      }
    });
    refrescar();
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    return { exito: true, id: datos.cajaId };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Guarda el desglose inicial/actual de efectivo de la caja por denominación.
 * Exclusivo del usuario configurado como supervisor; al guardarse habilita el
 * acceso a «Movimientos de caja».
 */
export async function guardarDesgloseCajaAction(datos: {
  cajaId: string;
  fondo?: number;
  conteos: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  if (!esUuid(datos.cajaId) || !Array.isArray(datos.conteos)) {
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows } = await cliente.query<{
        id: string;
        tipo: "caja_chica" | "caja";
        moneda: "DOP" | "USD";
        fondo_fijo: string;
        supervisor_id: string | null;
      }>(
        `SELECT id, tipo, moneda, fondo_fijo, supervisor_id
           FROM contabilidad.caja
          WHERE id = $1 AND eliminada_en IS NULL
          FOR UPDATE`,
        [datos.cajaId],
      );
      const caja = rows[0];
      if (!caja) throw new Rechazo("no_encontrada");
      if (caja.supervisor_id !== usuario.id) throw new Rechazo("solo_supervisor");

      const permitidas = denominacionesDe(caja.moneda);
      const porValor = new Map(permitidas.map((d) => [d.valor, d.tipo]));
      const limpias = datos.conteos
        .filter((c) => porValor.has(Number(c.denominacion)))
        .map((c) => ({
          denominacion: Number(c.denominacion),
          tipo: porValor.get(Number(c.denominacion))!,
          cantidad: Math.max(0, Math.trunc(Number(c.cantidad) || 0)),
        }));

      const total = redondear(totalContado(limpias));
      const objetivo =
        caja.tipo === "caja"
          ? total
          : redondear(datos.fondo && datos.fondo > 0 ? datos.fondo : Number(caja.fondo_fijo));
      if (caja.tipo !== "caja" && (!(total > 0) || Math.abs(total - objetivo) > 0.005)) {
        throw new Rechazo("desglose_no_coincide");
      }

      await fijarAccion(cliente, "editar");
      await cliente.query(`DELETE FROM contabilidad.caja_desglose WHERE caja_id = $1`, [datos.cajaId]);

      for (const item of limpias) {
        if (item.cantidad <= 0) continue;
        await cliente.query(
          `INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad)
           VALUES ($1, $2, $3, $4)`,
          [datos.cajaId, item.denominacion, item.tipo, item.cantidad],
        );
      }

      await cliente.query(
        `UPDATE contabilidad.caja
            SET desglose_configurado = true,
                fondo_fijo = $2,
                saldo_actual = CASE
                  WHEN tipo = 'caja' THEN $2
                  WHEN EXISTS (SELECT 1 FROM contabilidad.caja_movimiento WHERE caja_id = $1)
                  THEN saldo_actual
                  ELSE $2
                END
          WHERE id = $1`,
        [datos.cajaId, objetivo],
      );
    });
    refrescar();
    return { exito: true, id: datos.cajaId };
  } catch (error) {
    return fallo(error);
  }
}

// ---------------------------------------------------------------------------
// Salidas de caja
// ---------------------------------------------------------------------------

/**
 * Registra una salida de caja chica con comprobante (B11 automático vigente o
 * comprobante de factura manual si se marca «Factura con comprobante»),
 * persona a quien fue entregado y desglose exacto del efectivo utilizado.
 */
export async function registrarMovimientoCajaAction(datos: FormData): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");

  const cajaId = texto(datos, "cajaId", 40);
  const fecha = texto(datos, "fecha", 10);
  const monto = redondear(Number(texto(datos, "monto", 20)));
  const concepto = texto(datos, "concepto");
  const entregadoA = texto(datos, "entregadoA", 160);
  const facturaConComprobante = texto(datos, "facturaConComprobante", 5) === "1";
  const comprobanteManual = texto(datos, "comprobante", 40).toUpperCase();
  const categoriaId = texto(datos, "categoriaId", 40) || null;
  const desgloseCrudo = String(datos.get("desglose") ?? "");
  const archivo = datos.get("adjunto");

  if (!esUuid(cajaId) || !esFechaIso(fecha) || !(monto > 0) || concepto.length < 2) {
    return { exito: false, error: "datos_invalidos" };
  }
  if (entregadoA.length < 2) return { exito: false, error: "entregado_requerido" };
  if (facturaConComprobante && !comprobanteManual) {
    return { exito: false, error: "comprobante_requerido" };
  }

  let conteosEntrada: { denominacion: number; cantidad: number }[] = [];
  try {
    const parsed = JSON.parse(desgloseCrudo);
    if (Array.isArray(parsed)) conteosEntrada = parsed;
  } catch {
    return { exito: false, error: "desglose_no_coincide" };
  }

  const hayArchivo = archivo instanceof File && archivo.size > 0;
  if (
    hayArchivo &&
    (archivo.size > MAXIMO_ADJUNTO || !(TIPOS_ADJUNTO as readonly string[]).includes(archivo.type))
  ) {
    return { exito: false, error: "archivo_invalido" };
  }

  try {
    let ruta: string | null = null;
    if (hayArchivo) {
      const extension = archivo.type === "application/pdf" ? "pdf" : archivo.type.split("/")[1];
      ruta = `${fecha.slice(0, 4)}/${fecha.slice(5, 7)}/cajas/${cajaId}/${randomUUID()}.${extension}`;
      const subida = await subirContable(ruta, archivo);
      if (!subida.ok) return { exito: false, error: "error" };
    }

    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const caja = await bloquearCaja(cliente, cajaId);
      if (!caja.desglose_configurado) throw new Rechazo("desglose_requerido");
      if (Number(caja.saldo_actual) < monto) throw new Rechazo("saldo_insuficiente");

      // Validar que el desglose del efectivo utilizado coincida exactamente con el monto
      // y que ninguna denominación exceda la cantidad física disponible en caja.
      const desgloseLimpio = normalizarDesglose(caja.moneda, conteosEntrada);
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
          [seq.id, usuario.id],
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
          usuario.id,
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
    });

    refrescar();
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Liquida un vale: lo gastado pasa a gasto con su asiento y lo que sobra
 * vuelve al efectivo. Gastado = 0 es una devolución completa.
 */
export async function liquidarValeAction(datos: {
  movimientoId: string;
  fecha: string;
  montoGastado: number;
  categoriaId?: string | null;
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  const gastado = redondear(datos.montoGastado);

  if (!esUuid(datos.movimientoId) || !esFechaIso(datos.fecha) || !(gastado >= 0)) {
    return { exito: false, error: "datos_invalidos" };
  }
  if (gastado > 0 && !esUuid(datos.categoriaId)) return { exito: false, error: "falta_categoria" };

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: vales } = await cliente.query<{
        caja_id: string;
        monto: string;
        concepto: string;
        persona_id: string | null;
      }>(
        `SELECT caja_id, monto, concepto, persona_id FROM contabilidad.caja_movimiento
          WHERE id = $1 AND tipo = 'vale' AND estado = 'pendiente' FOR UPDATE`,
        [datos.movimientoId],
      );
      const vale = vales[0];
      if (!vale) throw new Rechazo("no_encontrada");
      if (gastado > Number(vale.monto)) throw new Rechazo("datos_invalidos");

      const caja = await bloquearCaja(cliente, vale.caja_id);
      await fijarAccion(cliente, "editar");
      await cliente.query(
        `UPDATE contabilidad.caja_movimiento SET estado = 'completado' WHERE id = $1`,
        [datos.movimientoId],
      );

      if (gastado > 0) {
        const { rows: cat } = await cliente.query<{ cuenta_id: string | null }>(
          `SELECT cuenta_id FROM contabilidad.categoria WHERE id = $1 AND activa`,
          [datos.categoriaId],
        );
        if (!cat[0]?.cuenta_id) throw new Rechazo("falta_categoria");

        await fijarAccion(cliente, "crear");
        const { rows } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.caja_movimiento
             (numero, caja_id, fecha, periodo_id, tipo, monto, concepto, persona_id,
              estado, creado_por)
           VALUES (contabilidad.siguiente_numero('CJ'), $1, $2, contabilidad.periodo_para($2::date),
                   'gasto', $3, $4, $5, 'pendiente', $6)
           RETURNING id`,
          [vale.caja_id, datos.fecha, gastado, vale.concepto, vale.persona_id, usuario.id],
        );
        await cliente.query(
          `SELECT contabilidad.crear_asiento($1::date, $2, 'automatico', 'caja_movimiento', $3, $4::jsonb)`,
          [
            datos.fecha,
            `${caja.nombre}: ${vale.concepto}`,
            rows[0].id,
            aJsonDeAsiento(
              lineasDeGastoCaja({
                cuentaGasto: cat[0].cuenta_id,
                cuentaCaja: caja.cuenta_id,
                monto: gastado,
                concepto: vale.concepto,
                nombreCaja: caja.nombre,
              }),
            ),
          ],
        );
      }

      const devuelto = redondear(Number(vale.monto) - gastado);
      if (devuelto > 0) {
        await cliente.query(
          `UPDATE contabilidad.caja SET saldo_actual = saldo_actual + $1 WHERE id = $2`,
          [devuelto, vale.caja_id],
        );
      }
      return datos.movimientoId;
    });

    refrescar();
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

// ---------------------------------------------------------------------------
// Arqueo: conteo y aprobación
// ---------------------------------------------------------------------------

/**
 * Registra el conteo físico. No toca el saldo ni la contabilidad: eso pasa al
 * aprobarlo, para que una sola persona no pueda contar y a la vez ajustar.
 */
export async function realizarArqueoAction(datos: {
  cajaId: string;
  fecha: string;
  conteos: { denominacion: number; cantidad: number }[];
  justificacion?: string;
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");

  if (!esUuid(datos.cajaId) || !esFechaIso(datos.fecha) || !Array.isArray(datos.conteos)) {
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const caja = await bloquearCaja(cliente, datos.cajaId);

      const { rows: abiertos } = await cliente.query(
        `SELECT 1 FROM contabilidad.arqueo
          WHERE caja_id = $1 AND estado IN ('abierto', 'cerrado') LIMIT 1`,
        [datos.cajaId],
      );
      if (abiertos.length > 0) throw new Rechazo("arqueo_pendiente");

      // Solo cuentan las denominaciones que existen para la moneda de la caja:
      // la lista viene del cliente y no se le cree.
      const conteosNormalizados = normalizarDesglose(caja.moneda, datos.conteos);
      const contadoPorClave = new Map(
        conteosNormalizados.map((c) => [claveDenominacion(c.denominacion), c.cantidad]),
      );

      // Leemos el desglose esperado actual del sistema para guardarlo junto al conteo físico.
      const { rows: desgloseSistema } = await cliente.query<{
        denominacion: number;
        cantidad: number;
      }>(
        `SELECT denominacion::float8 AS denominacion, cantidad::int AS cantidad
           FROM contabilidad.caja_desglose
          WHERE caja_id = $1`,
        [datos.cajaId],
      );
      const esperadoPorClave = new Map<number, number>();
      for (const d of desgloseSistema) {
        esperadoPorClave.set(
          claveDenominacion(d.denominacion),
          Math.max(0, Math.trunc(Number(d.cantidad) || 0)),
        );
      }

      const saldoSistema = redondear(Number(caja.saldo_actual) || 0);
      const saldoContado = redondear(totalContado(conteosNormalizados));
      const diferencia = redondear(saldoContado - saldoSistema);
      const justificacion = datos.justificacion?.trim().slice(0, 500) || null;

      if (diferencia !== 0 && (justificacion?.length ?? 0) < JUSTIFICACION_MINIMA) {
        throw new Rechazo("falta_justificacion");
      }

      await fijarAccion(cliente, "crear");
      const { rows } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.arqueo
           (numero, caja_id, fecha, periodo_id, saldo_sistema, saldo_contado, estado,
            justificacion, creado_por)
         VALUES (contabilidad.siguiente_numero('AR'), $1, $2, contabilidad.periodo_para($2::date),
                 $3, $4, 'cerrado', $5, $6)
         RETURNING id`,
        [datos.cajaId, datos.fecha, saldoSistema, saldoContado, justificacion, usuario.id],
      );
      const arqueoId = rows[0].id;

      for (const d of denominacionesDe(caja.moneda)) {
        const clave = claveDenominacion(d.valor);
        const cantidadFisica = contadoPorClave.get(clave) ?? 0;
        const cantidadEsperada = esperadoPorClave.get(clave) ?? 0;
        await cliente.query(
          `INSERT INTO contabilidad.arqueo_denominacion
             (arqueo_id, denominacion, tipo, cantidad, cantidad_esperada)
           VALUES ($1, $2, $3, $4, $5)`,
          [arqueoId, d.valor, d.tipo, cantidadFisica, cantidadEsperada],
        );
      }

      if (Math.abs(diferencia) >= UMBRAL_ALERTA_DIFERENCIA) {
        await cliente.query(
          `INSERT INTO contabilidad.alerta (tipo, severidad, tabla, registro_id, detalle)
           VALUES ('diferencia_caja', 'alta', 'arqueo', $1, $2::jsonb)`,
          [
            arqueoId,
            JSON.stringify({
              caja: caja.nombre,
              saldo_sistema: saldoSistema,
              saldo_contado: saldoContado,
              diferencia,
              justificacion,
            }),
          ],
        );
      }
      return arqueoId;
    });

    refrescar();
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Aprobación del supervisor. Quien contó no aprueba, salvo que nadie más
 * tenga el permiso (misma salida que el resto del módulo, §2.2). La
 * diferencia se aplica sobre el saldo de ESTE momento y no se sustituye por lo
 * contado, para no borrar gastos registrados entre el conteo y la firma.
 */
export async function aprobarArqueoAction(arqueoId: string): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.aprobar");
  if (!esUuid(arqueoId)) return { exito: false, error: "datos_invalidos" };

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows } = await cliente.query<{
        caja_id: string;
        fecha: string;
        numero: string;
        diferencia: string;
        estado: string;
        creado_por: string;
      }>(
        `SELECT caja_id, to_char(fecha, 'YYYY-MM-DD') AS fecha, numero, diferencia, estado, creado_por
           FROM contabilidad.arqueo WHERE id = $1 FOR UPDATE`,
        [arqueoId],
      );
      const arqueo = rows[0];
      if (!arqueo) throw new Rechazo("no_encontrada");
      if (arqueo.estado === "aprobado") throw new Rechazo("ya_aprobado");
      if (
        arqueo.creado_por === usuario.id &&
        (await otrosConPermiso(usuario.id, "contabilidad.aprobar")) > 0
      ) {
        throw new Rechazo("mismo_usuario");
      }

      const caja = await bloquearCaja(cliente, arqueo.caja_id);
      const diferencia = Number(arqueo.diferencia);

      if (diferencia !== 0) {
        if (Number(caja.saldo_actual) + diferencia < 0) throw new Rechazo("saldo_insuficiente");
        // Faltante o sobrante salen de un código de transacción; la línea de la
        // caja es la cuenta de esa caja. Si el código no tiene cuenta, el motor
        // lanza y no se aprueba nada a medias.
        const armado = partidasDeArqueo(diferencia, caja.cuenta_id)!;
        const lineas = await construirLineasPorCodigo(cliente, armado.partidas, armado.lineasExtra);
        await cliente.query(
          `SELECT contabilidad.crear_asiento($1::date, $2, 'automatico', 'arqueo', $3, $4::jsonb)`,
          [arqueo.fecha, `AR-${arqueo.numero} ${caja.nombre}`, arqueoId, aJsonDeAsiento(lineas)],
        );
        await cliente.query(
          `UPDATE contabilidad.caja SET saldo_actual = saldo_actual + $1 WHERE id = $2`,
          [diferencia, arqueo.caja_id],
        );
      }

      await fijarAccion(cliente, "aprobar");
      await cliente.query(
        `UPDATE contabilidad.arqueo
            SET estado = 'aprobado', revisado_por = $2, revisado_en = now()
          WHERE id = $1`,
        [arqueoId, usuario.id],
      );
      // Los movimientos hasta la fecha del arqueo quedan cubiertos por él.
      await cliente.query(
        `UPDATE contabilidad.caja_movimiento SET arqueo_id = $1
          WHERE caja_id = $2 AND arqueo_id IS NULL AND fecha <= $3::date`,
        [arqueoId, arqueo.caja_id, arqueo.fecha],
      );
      return arqueoId;
    });

    refrescar();
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

// ---------------------------------------------------------------------------
// Reposición del fondo
// ---------------------------------------------------------------------------

/**
 * Repone la caja desde banco con desglose de efectivo:
 *   · Monto a reponer = Fondo − Efectivo en caja (calculado en servidor).
 *   · Valida que el desglose de billetes y monedas coincida exactamente con el monto a reponer.
 *   · Asiento contable: todas las cuentas contables utilizadas en los gastos
 *     pendientes (débito) + faltante si existe (débito) contra el banco (crédito).
 *   · Movimiento bancario de débito en el banco seleccionado.
 *   · Registra el ingreso de reposición (`tipo = 'reposicion'`) con su desglose,
 *     suma cada denominación al efectivo en caja (`caja_desglose`), marca todas
 *     las salidas pendientes como `completado` (Histórico) y restaura `saldo_actual = fondo_fijo`.
 */
export async function reponerCajaDesdeBancoAction(datos: {
  cajaId: string;
  cuentaBancoId: string;
  monto?: number;
  fecha: string;
  concepto: string;
  desglose: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  const concepto = datos.concepto.trim().slice(0, 200);

  if (
    !esUuid(datos.cajaId) ||
    !esUuid(datos.cuentaBancoId) ||
    !esFechaIso(datos.fecha) ||
    concepto.length < 3 ||
    !Array.isArray(datos.desglose)
  ) {
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const caja = await bloquearCaja(cliente, datos.cajaId);
      const porReponer = Math.max(
        0,
        redondear(Number(caja.fondo_fijo) - Number(caja.saldo_actual)),
      );
      if (!(porReponer > 0)) throw new Rechazo("datos_invalidos");

      const desgloseLimpio = normalizarDesglose(caja.moneda, datos.desglose);
      const totalDesglose = redondear(totalContado(desgloseLimpio));
      if (desgloseLimpio.length === 0 || Math.abs(totalDesglose - porReponer) > 0.005) {
        throw new Rechazo("desglose_no_coincide");
      }

      const { rows: [banco] } = await cliente.query<{
        id: string;
        moneda: "DOP" | "USD";
        cuenta_contable_id: string;
      }>(
        `SELECT id, moneda, cuenta_contable_id
           FROM contabilidad.cuenta_bancaria
          WHERE id = $1 AND estado = 'activa'
          FOR UPDATE`,
        [datos.cuentaBancoId],
      );
      if (!banco) throw new Rechazo("no_encontrada");
      if (banco.moneda !== caja.moneda) throw new Rechazo("moneda_distinta");

      let tasa: number | null = null;
      let factor = 1;
      if (caja.moneda === "USD") {
        const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
          `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
          [datos.fecha],
        );
        if (!tasaRow?.tasa) throw new Rechazo("datos_invalidos");
        tasa = Number(tasaRow.tasa);
        factor = tasa;
      }

      const { rows: gastosPorCuenta } = await cliente.query<{
        cuenta_id: string | null;
        total: string;
      }>(
        `SELECT m.cuenta_gasto_id AS cuenta_id, sum(m.monto)::text AS total
           FROM contabilidad.caja_movimiento m
          WHERE m.caja_id = $1 AND m.tipo = 'gasto' AND m.estado = 'pendiente'
          GROUP BY m.cuenta_gasto_id
          ORDER BY sum(m.monto) DESC`,
        [datos.cajaId],
      );

      const totalGastos = redondear(
        gastosPorCuenta.reduce((acc, g) => acc + Number(g.total), 0),
      );
      const faltante = Math.max(0, redondear(porReponer - totalGastos));

      const lineas: { cuenta_id: string; debe?: number; haber?: number; descripcion: string }[] = [];
      let totalDebeDop = 0;

      for (const g of gastosPorCuenta) {
        const mDop = redondear(Number(g.total) * factor);
        if (mDop <= 0) continue;
        totalDebeDop = redondear(totalDebeDop + mDop);
        lineas.push({
          cuenta_id: g.cuenta_id ?? caja.cuenta_id,
          debe: mDop,
          descripcion: concepto,
        });
      }

      if (faltante > 0.005) {
        const { rows: [codFaltante] } = await cliente.query<{ cuenta_id: string | null }>(
          `SELECT cuenta_id FROM contabilidad.codigo_transaccion WHERE codigo = 'CAJ_ARQUEO_FALTANTE'`,
        );
        const faltanteDop = redondear(faltante * factor);
        totalDebeDop = redondear(totalDebeDop + faltanteDop);
        lineas.push({
          cuenta_id: codFaltante?.cuenta_id ?? caja.cuenta_id,
          debe: faltanteDop,
          descripcion: concepto,
        });
      }

      if (lineas.length === 0 || totalDebeDop <= 0) {
        throw new Rechazo("datos_invalidos");
      }

      lineas.push({
        cuenta_id: banco.cuenta_contable_id,
        haber: totalDebeDop,
        descripcion: concepto,
      });

      await fijarAccion(cliente, "crear");
      const { rows: [asientoRow] } = await cliente.query<{ id: string }>(
        `SELECT contabilidad.crear_asiento(
           $1::date, $2, 'automatico', 'caja_reposicion', $3::uuid, $4::jsonb
         ) AS id`,
        [datos.fecha, concepto, datos.cajaId, JSON.stringify(lineas)],
      );

      await cliente.query(
        `INSERT INTO contabilidad.movimiento_bancario
           (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
            concepto, origen_tabla, origen_id, creado_por)
         VALUES (
           contabilidad.siguiente_numero('MB'),
           $1,
           contabilidad.periodo_para($2::date),
           $2::date,
           'debito',
           $3::numeric,
           $4,
           $5::numeric,
           $6::numeric,
           $7,
           'caja_reposicion',
           $8::uuid,
           $9::uuid
         )`,
        [
          banco.id,
          datos.fecha,
          porReponer.toFixed(2),
          caja.moneda,
          tasa,
          totalDebeDop.toFixed(2),
          concepto,
          asientoRow.id,
          usuario.id,
        ],
      );

      await cliente.query(
        `INSERT INTO contabilidad.caja_movimiento
           (numero, caja_id, fecha, periodo_id, tipo, monto, concepto, desglose, estado, creado_por)
         VALUES (
           contabilidad.siguiente_numero('CJ'),
           $1,
           $2::date,
           contabilidad.periodo_para($2::date),
           'reposicion',
           $3::numeric,
           $4,
           $5::jsonb,
           'completado',
           $6::uuid
         )`,
        [
          datos.cajaId,
          datos.fecha,
          porReponer.toFixed(2),
          concepto,
          JSON.stringify(desgloseLimpio),
          usuario.id,
        ],
      );

      await fijarAccion(cliente, "editar");
      await cliente.query(
        `UPDATE contabilidad.caja_movimiento
            SET estado = 'completado'
          WHERE caja_id = $1 AND tipo = 'gasto' AND estado = 'pendiente'`,
        [datos.cajaId],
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
            SET saldo_actual = fondo_fijo,
                desglose_configurado = true
          WHERE id = $1`,
        [datos.cajaId],
      );

      return asientoRow.id;
    });

    refrescar();
    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

// ---------------------------------------------------------------------------
// Caja General — Etapa #1 (Eliminar, Abrir, Ingreso, Egreso, Cuadre y Cierre)
// ---------------------------------------------------------------------------

/**
 * Elimina una caja (baja lógica en bitácora) exclusivamente por el Supervisor
 * cuando su saldo actual, su desglose de efectivo y sus movimientos abiertos
 * estén exactamente en 0.00.
 */
export async function eliminarCajaAction(cajaId: string): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  if (!esUuid(cajaId)) return { exito: false, error: "datos_invalidos" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows } = await cliente.query<{
        id: string;
        supervisor_id: string | null;
        saldo_actual: string;
      }>(
        `SELECT id, supervisor_id, saldo_actual
           FROM contabilidad.caja
          WHERE id = $1 AND eliminada_en IS NULL
          FOR UPDATE`,
        [cajaId],
      );
      const caja = rows[0];
      if (!caja) throw new Rechazo("no_encontrada");
      if (caja.supervisor_id !== usuario.id) throw new Rechazo("solo_supervisor");

      const saldo = redondear(Number(caja.saldo_actual) || 0);
      if (Math.abs(saldo) > 0.005) throw new Rechazo("caja_con_saldo");

      const { rows: [desg] } = await cliente.query<{ total: string }>(
        `SELECT COALESCE(SUM(denominacion * cantidad), 0)::text AS total
           FROM contabilidad.caja_desglose
          WHERE caja_id = $1`,
        [cajaId],
      );
      if (Math.abs(redondear(Number(desg?.total ?? 0))) > 0.005) {
        throw new Rechazo("caja_con_saldo");
      }

      const { rowCount: abiertos } = await cliente.query(
        `SELECT 1 FROM contabilidad.caja_movimiento
          WHERE caja_id = $1 AND estado = 'pendiente'
          LIMIT 1`,
        [cajaId],
      );
      if (abiertos && abiertos > 0) throw new Rechazo("caja_con_saldo");

      await fijarAccion(cliente, "anular", "Eliminación de caja en 0.00 por supervisor");
      await cliente.query(`DELETE FROM contabilidad.caja_desglose WHERE caja_id = $1`, [cajaId]);
      await cliente.query(
        `UPDATE contabilidad.caja
            SET estado = 'inactiva',
                abierta = false,
                eliminada_en = now(),
                eliminada_por = $2
          WHERE id = $1`,
        [cajaId, usuario.id],
      );
    });
    refrescar();
    return { exito: true, id: cajaId };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Abre una Caja General cerrada (o pendiente de desglose inicial).
 *   · Si aún no tenía desglose configurado, únicamente el Supervisor puede
 *     configurar el desglose inicial y abrirla.
 *   · Si el Supervisor envía conteos al abrir, actualiza el desglose físico y
 *     el saldo de apertura; si no, conserva el efectivo actual y marca `abierta = true`.
 */
export async function abrirCajaGeneralAction(datos: {
  cajaId: string;
  conteos?: { denominacion: number; cantidad: number }[];
  actualizarDesglose?: boolean;
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  if (!esUuid(datos.cajaId)) return { exito: false, error: "datos_invalidos" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const caja = await bloquearCaja(cliente, datos.cajaId);
      if (caja.tipo !== "caja") throw new Rechazo("datos_invalidos");

      const esSupervisor = caja.supervisor_id === usuario.id;
      if (!caja.desglose_configurado && !esSupervisor) {
        throw new Rechazo("solo_supervisor");
      }

      await fijarAccion(cliente, "editar", "Apertura de caja general");

      if (esSupervisor && datos.actualizarDesglose && Array.isArray(datos.conteos)) {
        const desgloseLimpio = normalizarDesglose(caja.moneda, datos.conteos);
        const total = redondear(totalContado(desgloseLimpio));

        await cliente.query(`DELETE FROM contabilidad.caja_desglose WHERE caja_id = $1`, [
          datos.cajaId,
        ]);
        for (const item of desgloseLimpio) {
          await cliente.query(
            `INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad)
             VALUES ($1, $2, $3, $4)`,
            [datos.cajaId, item.denominacion, item.tipo, item.cantidad],
          );
        }

        await cliente.query(
          `UPDATE contabilidad.caja
              SET abierta = true,
                  desglose_configurado = true,
                  saldo_actual = $2,
                  fondo_fijo = $2
            WHERE id = $1`,
          [datos.cajaId, total],
        );
      } else {
        await cliente.query(
          `UPDATE contabilidad.caja
              SET abierta = true,
                  desglose_configurado = true
            WHERE id = $1`,
          [datos.cajaId],
        );
      }
    });
    refrescar();
    return { exito: true, id: datos.cajaId };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Registra un Ingreso en Caja General con desglose físico exacto y asiento automático:
 *   · Débito: Cuenta contable de la Caja
 *   · Crédito: Cuenta contable elegida en «Tipo de ingreso»
 */
export async function registrarIngresoCajaGeneralAction(datos: {
  cajaId: string;
  cuentaIngresoId: string;
  concepto: string;
  monto: number;
  fecha: string;
  desglose: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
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
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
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
          usuario.id,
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
    });

    refrescar();
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Registra un Egreso en Caja General validando estrictamente el saldo y stock
 * físico por denominación, y genera el asiento automático:
 *   · Débito: Cuenta contable elegida en «Tipo de egreso»
 *   · Crédito: Cuenta contable de la Caja
 */
export async function registrarEgresoCajaGeneralAction(datos: {
  cajaId: string;
  cuentaEgresoId: string;
  concepto: string;
  monto: number;
  fecha: string;
  desglose: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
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
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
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
          usuario.id,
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
    });

    refrescar();
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    return { exito: true, id };
  } catch (error) {
    return fallo(error);
  }
}

/**
 * Ejecuta «Cuadre y cierre» de una Caja General (exclusivo del Supervisor):
 *   · Registra el cuadre físico comparativo (esperado vs contado por denominación).
 *   · Mueve todos los Ingresos y Egresos del turno actual al Historial (`completado`).
 *   · Actualiza el desglose físico y marca la caja como Cerrada (`abierta = false`).
 */
export async function cuadreYCierreCajaGeneralAction(datos: {
  cajaId: string;
  fecha: string;
  conteos: { denominacion: number; cantidad: number }[];
  justificacion?: string;
}): Promise<ResultadoCaja> {
  const usuario = await requerirPermiso("contabilidad.registrar");
  if (!esUuid(datos.cajaId) || !esFechaIso(datos.fecha) || !Array.isArray(datos.conteos)) {
    return { exito: false, error: "datos_invalidos" };
  }

  try {
    const arqueoId = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const caja = await bloquearCaja(cliente, datos.cajaId);
      if (caja.tipo !== "caja") throw new Rechazo("datos_invalidos");
      if (caja.supervisor_id !== usuario.id) throw new Rechazo("solo_supervisor");
      if (!caja.abierta) throw new Rechazo("caja_cerrada");

      const permitidas = denominacionesDe(caja.moneda);
      const conteoPorClave = new Map<number, number>();
      for (const c of datos.conteos) {
        const clave = claveDenominacion(Number(c.denominacion));
        const cant = Math.max(0, Math.trunc(Number(c.cantidad) || 0));
        conteoPorClave.set(clave, (conteoPorClave.get(clave) ?? 0) + cant);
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
      const esperadoPorClave = new Map<number, number>();
      for (const f of stockFilas) {
        esperadoPorClave.set(
          claveDenominacion(f.denominacion),
          Math.max(0, Math.trunc(Number(f.cantidad) || 0)),
        );
      }

      const saldoSistema = redondear(Number(caja.saldo_actual) || 0);
      const saldoContado = redondear(
        totalContado(
          permitidas.map((d) => ({
            denominacion: d.valor,
            cantidad: conteoPorClave.get(claveDenominacion(d.valor)) ?? 0,
          })),
        ),
      );
      const diferencia = redondear(saldoContado - saldoSistema);
      const justificacion = (datos.justificacion ?? "").trim().slice(0, 500) || null;

      if (Math.abs(diferencia) > 0.005 && (!justificacion || justificacion.length < JUSTIFICACION_MINIMA)) {
        throw new Rechazo("falta_justificacion");
      }

      await fijarAccion(cliente, "crear", "Cuadre y cierre de caja general");
      const { rows: [arq] } = await cliente.query<{ id: string; numero: number }>(
        `INSERT INTO contabilidad.arqueo
           (numero, caja_id, fecha, periodo_id, saldo_sistema, saldo_contado,
            estado, justificacion, revisado_por, revisado_en, creado_por)
         VALUES (
           contabilidad.siguiente_numero('AR'),
           $1, $2::date, contabilidad.periodo_para($2::date),
           $3::numeric, $4::numeric,
           'cerrado', $5, $6, now(), $6
         )
         RETURNING id, numero::int AS numero`,
        [
          datos.cajaId,
          datos.fecha,
          saldoSistema.toFixed(2),
          saldoContado.toFixed(2),
          justificacion,
          usuario.id,
        ],
      );

      // Diferencia de efectivo, asiento contra la cuenta de la caja (solo Caja General):
      //   · Faltante → CAJ_GENERAL_FALTANTE (1.1.2.2) a débito, caja a crédito.
      //   · Sobrante → caja a débito, CAJ_GENERAL_SOBRANTE (4.3.4) a crédito.
      // El saldo de la caja queda en lo contado (UPDATE de abajo), que es justo
      // saldo_sistema + diferencia: libro y caja cuadran. Con 0.00 no hay asiento.
      if (Math.abs(diferencia) > 0.005) {
        // El asiento va en pesos: una caja en USD se convierte a la tasa del día.
        let factor = 1;
        if (caja.moneda === "USD") {
          const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
            `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
            [datos.fecha],
          );
          if (!tasaRow?.tasa) throw new Rechazo("datos_invalidos");
          factor = Number(tasaRow.tasa);
        }
        const montoDop = redondear(Math.abs(diferencia) * factor);
        const etiqueta = diferencia < 0 ? "Faltante" : "Sobrante";
        const descripcion = `${etiqueta} AR-${arq.numero}: ${justificacion ?? ""}`.slice(0, 200);
        const armado = partidasDeArqueo(
          diferencia < 0 ? -montoDop : montoDop,
          caja.cuenta_id,
          CODIGOS_DIFERENCIA_CAJA_GENERAL,
          descripcion,
        )!;
        const lineas = await construirLineasPorCodigo(cliente, armado.partidas, armado.lineasExtra);
        await cliente.query(
          `SELECT contabilidad.crear_asiento($1::date, $2, 'automatico', 'arqueo', $3::uuid, $4::jsonb)`,
          [
            datos.fecha,
            `AR-${arq.numero} ${etiqueta} de caja · ${caja.nombre}`.slice(0, 200),
            arq.id,
            aJsonDeAsiento(lineas),
          ],
        );
      }

      for (const d of permitidas) {
        const clave = claveDenominacion(d.valor);
        const cantEsperada = esperadoPorClave.get(clave) ?? 0;
        const cantFisica = conteoPorClave.get(clave) ?? 0;
        if (cantEsperada === 0 && cantFisica === 0) continue;
        await cliente.query(
          `INSERT INTO contabilidad.arqueo_denominacion
             (arqueo_id, denominacion, tipo, cantidad_esperada, cantidad)
           VALUES ($1, $2, $3, $4, $5)`,
          [arq.id, d.valor, d.tipo, cantEsperada, cantFisica],
        );
      }

      if (Math.abs(diferencia) >= UMBRAL_ALERTA_DIFERENCIA) {
        await cliente.query(
          `INSERT INTO contabilidad.alerta (tipo, severidad, tabla, registro_id, detalle)
           VALUES ('diferencia_caja', 'alta', 'arqueo', $1, $2::jsonb)`,
          [
            arq.id,
            JSON.stringify({
              caja: caja.nombre,
              arqueo: arq.numero,
              diferencia,
              moneda: caja.moneda,
            }),
          ],
        );
      }

      // Todos los ingresos y egresos del turno actual pasan al Historial
      await fijarAccion(cliente, "editar", "Cierre de turno de caja general");
      await cliente.query(
        `UPDATE contabilidad.caja_movimiento
            SET estado = 'completado',
                arqueo_id = $2
          WHERE caja_id = $1
            AND tipo IN ('ingreso', 'egreso')
            AND estado = 'pendiente'`,
        [datos.cajaId, arq.id],
      );

      // Actualiza el desglose físico al conteo verificado y deja la caja Cerrada
      await cliente.query(`DELETE FROM contabilidad.caja_desglose WHERE caja_id = $1`, [
        datos.cajaId,
      ]);
      for (const d of permitidas) {
        const cantFisica = conteoPorClave.get(claveDenominacion(d.valor)) ?? 0;
        if (cantFisica <= 0) continue;
        await cliente.query(
          `INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad)
           VALUES ($1, $2, $3, $4)`,
          [datos.cajaId, d.valor, d.tipo, cantFisica],
        );
      }

      await cliente.query(
        `UPDATE contabilidad.caja
            SET saldo_actual = $2::numeric,
                fondo_fijo = $2::numeric,
                abierta = false
          WHERE id = $1`,
        [datos.cajaId, saldoContado.toFixed(2)],
      );

      return arq.id;
    });

    refrescar();
    return { exito: true, id: arqueoId };
  } catch (error) {
    return fallo(error);
  }
}
