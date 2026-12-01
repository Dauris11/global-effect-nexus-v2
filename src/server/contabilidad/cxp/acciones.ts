"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { claveDenominacion, denominacionesDe, redondear, totalContado } from "@/lib/contabilidad/cajas";
import { consultar, consultarUna, enTransaccionComo } from "@/lib/db";
import { esFechaIso, esFormaPago, esUuid, montoValido, tasaValida, type Moneda } from "@/lib/contabilidad/formato";
import { usuarioTienePermiso } from "@/lib/rbac";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import type { VistaAsiento } from "@/lib/contabilidad/vista-asiento";
import { vistaDeAsientoContabilizado } from "@/server/contabilidad/asientos/vista";
import type { DesgloseDenominacion } from "@/server/contabilidad/cajas/consultas";
import { errorDeCodigoSql, vistaPreviaDePagoCxp } from "@/server/contabilidad/proveedores/asiento";
import { contextoDe, estadoDeError, type EstadoErrorContable } from "@/server/contabilidad/sesion";

/**
 * Programar y pagar cuentas por pagar (§4.5).
 *
 * Programar es planificación (fecha prevista, cuenta de salida y, para lo
 * que vino de una solicitud, su categoría real): `registrar`. Pagar mueve
 * dinero: `aprobar`. Para transferencias/cheques/tarjetas lo hace la función
 * `pagar_cxp` en una sola transacción; para `efectivo` se integra directamente
 * con una Caja General activa (excluyendo Cajas Chicas), validando saldo y
 * desglose físico por denominación, contabilizando `CxP (Débito) vs Caja (Crédito)`
 * y registrando el egreso automático en la caja.
 */

export type EstadoCxpAccion = {
  estado:
    | "inicial"
    | "ok"
    | "no_permitido"
    | "datos_invalidos"
    | "monto_invalido"
    | "tasa_requerida"
    | "supera_saldo"
    | "moneda_distinta"
    | "no_admite"
    | "caja_requerida"
    | "caja_cerrada"
    | "caja_no_valida"
    | "saldo_caja_insuficiente"
    | "desglose_no_coincide"
    | "denominacion_insuficiente"
    | "categoria_sin_cuenta"
    | "proveedor_codigo_sin_cuenta"
    | "proveedor_cuenta_no_valida"
    | EstadoErrorContable;
  id?: string;
  /** Nombre del código de transacción implicado (para el texto del error). */
  codigo?: string;
};

class ErrorPagoEfectivo extends Error {
  constructor(public readonly estado: EstadoCxpAccion["estado"]) {
    super(estado);
  }
}

function texto(datos: FormData, campo: string, maximo = 200): string {
  return String(datos.get(campo) ?? "").trim().slice(0, maximo);
}

function refrescar(): void {
  programarDespachoCorreo();
  revalidatePath("/[locale]/contabilidad", "layout");
  revalidatePath("/[locale]/portal/contabilidad", "page");
  revalidatePath("/[locale]/contabilidad/cajas", "layout");
  revalidatePath("/[locale]/contabilidad/asientos", "layout");
  revalidatePath("/[locale]/contabilidad/recibos", "layout");
  revalidatePath("/[locale]/contabilidad/cuentas-por-pagar/solicitudes", "page");
  revalidatePath("/[locale]/portal/estudiante/solicitudes", "page");
  revalidatePath("/[locale]/administrativo/solicitudes", "page");
}

function normalizarDesgloseEfectivo(
  moneda: Moneda,
  entrada: readonly { denominacion: number; cantidad: number }[],
): DesgloseDenominacion[] {
  const permitidas = new Map(
    denominacionesDe(moneda).map((d) => [claveDenominacion(d.valor), d]),
  );
  const acumulado = new Map<number, { denominacion: number; tipo: "billete" | "moneda"; cantidad: number }>();

  for (const item of entrada) {
    const clave = claveDenominacion(Number(item.denominacion));
    const def = permitidas.get(clave);
    if (!def) continue;
    const cant = Math.max(0, Math.trunc(Number(item.cantidad) || 0));
    if (cant <= 0) continue;
    const prev = acumulado.get(clave);
    acumulado.set(clave, {
      denominacion: def.valor,
      tipo: def.tipo,
      cantidad: (prev?.cantidad ?? 0) + cant,
    });
  }

  return Array.from(acumulado.values()).sort((a, b) => b.denominacion - a.denominacion);
}

/**
 * Si la CxP quedó completamente pagada y proviene de una solicitud (vía factura o directa),
 * sincroniza el estado en «Mis Solicitudes» a «Pagada» (Etapa 2).
 */
async function sincronizarSolicitudPagada(
  cliente: PoolClient,
  cxpId: string,
  usuarioId: string,
): Promise<void> {
  const vinculo = await cliente.query<{
    estado: string;
    solicitud_id: string | null;
  }>(
    `SELECT x.estado,
            coalesce(x.solicitud_id, f.solicitud_id) AS solicitud_id
       FROM contabilidad.cuenta_por_pagar x
       LEFT JOIN contabilidad.factura_proveedor f ON f.id = x.factura_id
      WHERE x.id = $1`,
    [cxpId],
  );
  const filaCxp = vinculo.rows[0];
  if (filaCxp?.estado !== "pagada" || !filaCxp.solicitud_id) return;

  const resSol = await cliente.query<{
    estado: string;
    folio: number;
    titulo: string;
    solicitante_id: string | null;
  }>(
    `SELECT estado, folio::int AS folio, titulo, solicitante_id
       FROM public.solicitud
      WHERE id = $1
      FOR UPDATE`,
    [filaCxp.solicitud_id],
  );
  const sol = resSol.rows[0];
  if (!sol || sol.estado === "pagada") return;

  await cliente.query(
    `UPDATE public.solicitud
        SET estado = 'pagada',
            resuelta_en = coalesce(resuelta_en, now())
      WHERE id = $1`,
    [filaCxp.solicitud_id],
  );
  await cliente.query(
    `INSERT INTO public.solicitud_paso
       (solicitud_id, estado_anterior, estado_nuevo, usuario_id)
     VALUES ($1, $2, 'pagada', $3)`,
    [filaCxp.solicitud_id, sol.estado, usuarioId],
  );
  if (sol.solicitante_id && sol.solicitante_id !== usuarioId) {
    const rolRes = await cliente.query<{ nombre: string }>(
      `SELECT r.nombre FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id WHERE u.id = $1`,
      [sol.solicitante_id],
    );
    const enlace =
      rolRes.rows[0]?.nombre === "estudiante"
        ? "/portal/estudiante/solicitudes"
        : "/administrativo/solicitudes";
    await cliente.query(
      `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT u.id, $2, 'pagada', 'solicitud', $3
         FROM public.usuario u
        WHERE u.id = $1 AND u.activo`,
      [sol.solicitante_id, `#${sol.folio} · ${sol.titulo}`, enlace],
    );
  }
}

export async function programarCxp(
  _previo: EstadoCxpAccion,
  datos: FormData,
): Promise<EstadoCxpAccion> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const fecha = texto(datos, "fecha", 10);
  const cuenta = texto(datos, "cuenta", 40);
  const categoria = texto(datos, "categoria", 40);
  const fondo = texto(datos, "fondo", 40);
  const proyecto = texto(datos, "proyecto", 40);
  if (!esUuid(id) || !esFechaIso(fecha) || !esUuid(cuenta) || (categoria && !esUuid(categoria)) || !esUuid(fondo)
      || (proyecto && !esUuid(proyecto))) {
    return { estado: "datos_invalidos" };
  }

  try {
    const ok = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rowCount } = await cliente.query(
        `UPDATE contabilidad.cuenta_por_pagar x
            SET fecha_programada = $2, cuenta_salida_id = $3,
                categoria_id = CASE
                  WHEN NULLIF($4, '') IS NOT NULL THEN $4::uuid
                  WHEN x.origen = 'factura' THEN NULL
                  ELSE x.categoria_id
                END,
                fondo_id = $5,
                proyecto_id = NULLIF($6, '')::uuid,
                estado = CASE WHEN estado = 'pendiente' THEN 'programada' ELSE estado END
          WHERE x.id = $1 AND x.estado IN ('pendiente', 'programada', 'pagada_parcial')
            AND (SELECT moneda FROM contabilidad.cuenta_bancaria WHERE id = $3) = x.moneda
            AND (NULLIF($4, '') IS NOT NULL OR x.origen = 'factura' OR x.categoria_id IS NOT NULL)`,
        [id, fecha, cuenta, categoria, fondo, proyecto],
      );
      return (rowCount ?? 0) > 0;
    });
    if (!ok) return { estado: "moneda_distinta" };
    refrescar();
    return { estado: "ok", id };
  } catch (error) {
    return { estado: estadoDeError(error) };
  }
}

export async function pagarCxp(
  _previo: EstadoCxpAccion,
  datos: FormData,
): Promise<EstadoCxpAccion> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.aprobar")) return { estado: "no_permitido" };

  const id = texto(datos, "id", 40);
  const cuenta = texto(datos, "cuenta", 40);
  const fecha = texto(datos, "fecha", 10);
  const forma = texto(datos, "forma_pago", 20);
  const monto = montoValido(texto(datos, "monto", 20));
  const moneda = texto(datos, "moneda", 3);
  const tasaTexto = texto(datos, "tasa", 20);

  if (forma === "efectivo") {
    return { estado: "desglose_no_coincide" };
  }
  if (!esUuid(id) || !esUuid(cuenta) || !esFechaIso(fecha) || !esFormaPago(forma)) {
    return { estado: "datos_invalidos" };
  }
  if (!monto) return { estado: "monto_invalido" };
  const tasa = moneda === "USD" ? tasaValida(tasaTexto) : null;
  if (moneda === "USD" && !tasa) return { estado: "tasa_requerida" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      await cliente.query(`SELECT contabilidad.pagar_cxp($1, $2, $3, $4, $5, $6, $7)`, [
        id, cuenta, fecha, monto, forma, texto(datos, "referencia", 120) || null, tasa,
      ]);

      await sincronizarSolicitudPagada(cliente, id, usuario.id);
    });
    refrescar();
    return { estado: "ok", id };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "";
    if (mensaje.includes("supera el saldo")) return { estado: "supera_saldo" };
    if (mensaje.includes("la cuenta de salida en")) return { estado: "moneda_distinta" };
    if (mensaje.includes("no admite pagos")) return { estado: "no_admite" };
    const deCodigo = await errorDeCodigoSql(error);
    if (deCodigo) return deCodigo;
    return { estado: estadoDeError(error) };
  }
}

/**
 * Obtiene el saldo y el desglose físico actualizado de una Caja General
 * justo antes de abrir el modal de salida de efectivo en un pago de factura.
 */
export async function obtenerDesgloseCajaParaPagoAction(cajaId: string): Promise<
  | {
      exito: true;
      saldoActual: string;
      moneda: Moneda;
      desglose: DesgloseDenominacion[];
    }
  | { exito: false; error: EstadoCxpAccion["estado"] }
> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(cajaId)) return { exito: false, error: "caja_requerida" };

  const caja = await consultarUna<{
    tipo: "caja_chica" | "caja";
    estado: "activa" | "inactiva";
    abierta: boolean;
    moneda: Moneda;
    saldo_actual: string;
  }>(
    `SELECT tipo, estado, COALESCE(abierta, true) AS abierta, moneda, saldo_actual::text AS saldo_actual
       FROM contabilidad.caja
      WHERE id = $1 AND eliminada_en IS NULL`,
    [cajaId],
  );
  if (!caja || caja.tipo !== "caja" || caja.estado !== "activa") {
    return { exito: false, error: "caja_no_valida" };
  }
  if (!caja.abierta) {
    return { exito: false, error: "caja_cerrada" };
  }

  const filas = await consultar<{
    denominacion: number;
    tipo: "billete" | "moneda";
    cantidad: number;
  }>(
    `SELECT denominacion::float8 AS denominacion, tipo, cantidad::int AS cantidad
       FROM contabilidad.caja_desglose
      WHERE caja_id = $1
      ORDER BY denominacion DESC`,
    [cajaId],
  );

  return {
    exito: true,
    saldoActual: caja.saldo_actual,
    moneda: caja.moneda,
    desglose: filas,
  };
}

/**
 * Registra el pago de una factura / CxP en efectivo integrado a una Caja General activa:
 *   1. Valida que la caja sea de tipo `caja` (no caja chica), esté activa y abierta,
 *      tenga moneda coincidente y saldo + denominaciones físicas suficientes.
 *   2. Crea el recibo de egreso contra la caja y lo contabiliza:
 *      Débito: Cuenta por Pagar (`2.1.1` o categoría de solicitud)
 *      Crédito: Cuenta contable de la Caja seleccionada (`1.1.1.1.1 Caja General`, etc.)
 *   3. Registra automáticamente el movimiento en `Egresos` (`contabilidad.caja_movimiento`),
 *      descuenta el desglose físico (`contabilidad.caja_desglose`) y actualiza `saldo_actual`.
 *   4. Inserta el pago en `contabilidad.pago`, actualiza el saldo/estado de la CxP y
 *      sincroniza la solicitud vinculada a `Pagada` si quedó saldada.
 */
export async function pagarCxpEfectivoAction(datos: {
  id: string;
  cajaId: string;
  fecha: string;
  monto: string;
  moneda: Moneda;
  tasa?: string;
  desglose: { denominacion: number; cantidad: number }[];
}): Promise<EstadoCxpAccion> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.aprobar")) return { estado: "no_permitido" };

  if (!esUuid(datos.id) || !esFechaIso(datos.fecha) || !Array.isArray(datos.desglose)) {
    return { estado: "datos_invalidos" };
  }
  if (!esUuid(datos.cajaId)) {
    return { estado: "caja_requerida" };
  }
  const montoStr = montoValido(String(datos.monto ?? "").trim());
  if (!montoStr) return { estado: "monto_invalido" };
  const montoNum = redondear(Number(montoStr));

  const tasa = datos.moneda === "USD" ? tasaValida(String(datos.tasa ?? "").trim()) : null;
  if (datos.moneda === "USD" && !tasa) return { estado: "tasa_requerida" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      // 1) Bloquear CxP y leer contexto de factura/proveedor
      const { rows: cxpRows } = await cliente.query<{
        id: string;
        origen: "factura" | "solicitud";
        factura_id: string | null;
        factura_numero: string | null;
        ncf: string | null;
        proveedor_id: string | null;
        tercero: string;
        concepto: string;
        moneda: Moneda;
        monto: string;
        pagado: string;
        saldo: string;
        categoria_id: string | null;
        fondo_id: string;
        proyecto_id: string | null;
        estado: string;
      }>(
        `SELECT x.id, x.origen, x.factura_id, f.numero::text AS factura_numero, f.ncf,
                x.proveedor_id, coalesce(p.nombre, x.beneficiario, '—') AS tercero,
                x.concepto, x.moneda, x.monto::text AS monto, x.pagado::text AS pagado,
                x.saldo::text AS saldo, x.categoria_id, x.fondo_id, x.proyecto_id, x.estado
           FROM contabilidad.cuenta_por_pagar x
           LEFT JOIN contabilidad.factura_proveedor f ON f.id = x.factura_id
           LEFT JOIN contabilidad.proveedor p ON p.id = x.proveedor_id
          WHERE x.id = $1
          FOR UPDATE OF x`,
        [datos.id],
      );
      const cxp = cxpRows[0];
      if (!cxp || cxp.estado === "pagada" || cxp.estado === "anulada") {
        throw new ErrorPagoEfectivo("no_admite");
      }
      if (montoNum <= 0 || montoNum > redondear(Number(cxp.saldo))) {
        throw new ErrorPagoEfectivo("supera_saldo");
      }
      if (cxp.moneda === "USD" && !tasa) {
        throw new ErrorPagoEfectivo("tasa_requerida");
      }

      // 2) Bloquear Caja General activa y abierta (excluyendo estrictamente cajas chicas)
      const { rows: cajaRows } = await cliente.query<{
        id: string;
        nombre: string;
        tipo: "caja_chica" | "caja";
        estado: "activa" | "inactiva";
        abierta: boolean;
        eliminada_en: string | null;
        moneda: Moneda;
        saldo_actual: string;
        cuenta_contable_id: string | null;
      }>(
        `SELECT id, nombre, tipo, estado, COALESCE(abierta, true) AS abierta,
                eliminada_en, moneda, saldo_actual::text AS saldo_actual, cuenta_contable_id
           FROM contabilidad.caja
          WHERE id = $1
          FOR UPDATE`,
        [datos.cajaId],
      );
      const caja = cajaRows[0];
      if (!caja || caja.eliminada_en !== null || caja.estado !== "activa" || caja.tipo !== "caja") {
        throw new ErrorPagoEfectivo("caja_no_valida");
      }
      if (!caja.abierta) {
        throw new ErrorPagoEfectivo("caja_cerrada");
      }
      if (caja.moneda !== cxp.moneda) {
        throw new ErrorPagoEfectivo("moneda_distinta");
      }
      if (redondear(Number(caja.saldo_actual)) < montoNum) {
        throw new ErrorPagoEfectivo("saldo_caja_insuficiente");
      }

      // 3) Validar desglose exacto e inventario físico de denominaciones en la caja
      const desgloseLimpio = normalizarDesgloseEfectivo(caja.moneda, datos.desglose);
      const totalDesglose = redondear(totalContado(desgloseLimpio));
      if (desgloseLimpio.length === 0 || Math.abs(totalDesglose - montoNum) > 0.005) {
        throw new ErrorPagoEfectivo("desglose_no_coincide");
      }

      const { rows: stockFilas } = await cliente.query<{
        denominacion: number;
        cantidad: number;
      }>(
        `SELECT denominacion::float8 AS denominacion, cantidad::int AS cantidad
           FROM contabilidad.caja_desglose
          WHERE caja_id = $1
          FOR UPDATE`,
        [caja.id],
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
          throw new ErrorPagoEfectivo("denominacion_insuficiente");
        }
      }

      // 4) Resolver cuenta de contrapartida (Débito: CxP 2.1.1 para facturas o categoría para solicitudes)
      let cuentaContraId: string | null = null;
      if (cxp.origen === "factura") {
        const { rows: [ctaRow] } = await cliente.query<{ id: string }>(
          `SELECT contabilidad._cuenta_de_codigo('PROV_PAGO_CXP') AS id`,
        );
        cuentaContraId = ctaRow?.id ?? null;
      } else if (cxp.categoria_id) {
        const { rows: [catRow] } = await cliente.query<{ cuenta_id: string | null }>(
          `SELECT cuenta_id FROM contabilidad.categoria WHERE id = $1`,
          [cxp.categoria_id],
        );
        cuentaContraId = catRow?.cuenta_id ?? null;
      }
      if (!cuentaContraId) {
        throw new ErrorPagoEfectivo("categoria_sin_cuenta");
      }

      // 5) Concepto claro para el recibo y el egreso automático en la caja
      const refFactura = cxp.ncf
        ? cxp.ncf
        : cxp.factura_numero
          ? `FP-${String(cxp.factura_numero).padStart(6, "0")}`
          : null;
      const partesConcepto = [
        cxp.origen === "factura"
          ? refFactura
            ? `Pago factura ${refFactura}`
            : "Pago factura"
          : "Pago CxP",
        cxp.tercero && cxp.tercero !== "—" ? cxp.tercero : null,
        cxp.concepto || null,
      ].filter(Boolean);
      const conceptoPago = partesConcepto.join(" · ").slice(0, 200);

      // 6) Crear recibo de egreso vinculado a la caja y contabilizar asiento (Débito CxP / Crédito Caja)
      const { rows: [reciboRow] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.recibo
           (tipo, numero, fecha, periodo_id, cuenta_bancaria_id, caja_id, moneda, tasa, monto, concepto,
            categoria_id, fondo_id, proyecto_id, beneficiario, forma_pago, referencia,
            cuenta_contrapartida_id, proveedor_id, cuenta_por_pagar_id, creado_por)
         VALUES (
           'egreso', contabilidad.siguiente_numero('CE'), $1::date, contabilidad.periodo_para($1::date),
           NULL, $2, $3, CASE WHEN $3 = 'USD' THEN $4::numeric ELSE NULL END, $5::numeric, $6,
           $7, $8, $9, $10, 'efectivo', NULL,
           $11, $12, $13, $14
         )
         RETURNING id`,
        [
          datos.fecha,
          caja.id,
          cxp.moneda,
          tasa,
          montoNum.toFixed(2),
          conceptoPago,
          cxp.categoria_id,
          cxp.fondo_id,
          cxp.proyecto_id,
          cxp.tercero,
          cuentaContraId,
          cxp.proveedor_id,
          cxp.id,
          usuario.id,
        ],
      );
      const reciboId = reciboRow.id;

      await cliente.query(`SELECT contabilidad.contabilizar_recibo($1)`, [reciboId]);

      // 7) Registrar automáticamente el egreso en la caja seleccionada
      await cliente.query(`SELECT set_config('app.accion', 'crear', true)`);
      const { rows: [movCajaRow] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.caja_movimiento
           (numero, caja_id, fecha, periodo_id, tipo, monto, concepto,
            cuenta_contrapartida_id, recibo_id, desglose, estado, creado_por)
         VALUES (
           contabilidad.siguiente_numero('CJ'),
           $1, $2::date, contabilidad.periodo_para($2::date),
           'egreso', $3::numeric, $4, $5, $6, $7::jsonb, 'pendiente', $8
         )
         RETURNING id`,
        [
          caja.id,
          datos.fecha,
          montoNum.toFixed(2),
          conceptoPago,
          cuentaContraId,
          reciboId,
          JSON.stringify(desgloseLimpio),
          usuario.id,
        ],
      );
      const cajaMovimientoId = movCajaRow.id;

      // 8) Descontar denominaciones físicas y actualizar saldo de la caja
      for (const item of desgloseLimpio) {
        const resUpdate = await cliente.query(
          `UPDATE contabilidad.caja_desglose
              SET cantidad = cantidad - $3,
                  actualizado_en = now()
            WHERE caja_id = $1 AND denominacion = $2 AND cantidad >= $3`,
          [caja.id, item.denominacion, item.cantidad],
        );
        if (resUpdate.rowCount !== 1) {
          throw new ErrorPagoEfectivo("denominacion_insuficiente");
        }
      }

      await cliente.query(
        `UPDATE contabilidad.caja
            SET saldo_actual = saldo_actual - $2::numeric
          WHERE id = $1`,
        [caja.id, montoNum.toFixed(2)],
      );

      // 9) Registrar pago de la CxP y actualizar saldo/estado
      const { rows: [pagoRow] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.pago
           (numero, cuenta_por_pagar_id, fecha, periodo_id, monto,
            cuenta_bancaria_id, caja_id, recibo_id, movimiento_id, caja_movimiento_id, creado_por)
         VALUES (
           contabilidad.siguiente_numero('PG'), $1, $2::date, contabilidad.periodo_para($2::date),
           $3::numeric, NULL, $4, $5, NULL, $6, $7
         )
         RETURNING id`,
        [cxp.id, datos.fecha, montoNum.toFixed(2), caja.id, reciboId, cajaMovimientoId, usuario.id],
      );

      await cliente.query(`SELECT set_config('app.accion', 'pagar', true)`);
      await cliente.query(
        `UPDATE contabilidad.cuenta_por_pagar
            SET pagado = pagado + $2::numeric,
                estado = CASE WHEN pagado + $2::numeric = monto THEN 'pagada' ELSE 'pagada_parcial' END
          WHERE id = $1`,
        [cxp.id, montoNum.toFixed(2)],
      );
      await cliente.query(`SELECT set_config('app.accion', '', true)`);

      // 10) Alerta §3.7 si la cuenta del proveedor cambió hace menos de 7 días
      if (cxp.proveedor_id) {
        const { rows: [cambioRow] } = await cliente.query<{ cambio: string | null }>(
          `SELECT max(creado_en)::text AS cambio
             FROM contabilidad.proveedor_cuenta_bancaria
            WHERE proveedor_id = $1 AND reemplazada_en IS NULL
              AND creado_en > now() - interval '7 days'
              AND EXISTS (SELECT 1 FROM contabilidad.proveedor_cuenta_bancaria a
                           WHERE a.proveedor_id = $1 AND a.reemplazada_en IS NOT NULL)`,
          [cxp.proveedor_id],
        );
        if (cambioRow?.cambio) {
          await cliente.query(
            `INSERT INTO contabilidad.alerta (tipo, severidad, tabla, registro_id, detalle)
             VALUES ('cambio_cuenta_y_pago', 'alta', 'pago', $1, $2::jsonb)`,
            [
              pagoRow.id,
              JSON.stringify({
                proveedor: cxp.tercero,
                cuenta_cambiada_en: cambioRow.cambio,
                monto: montoNum,
                moneda: cxp.moneda,
              }),
            ],
          );
        }
      }

      // 11) Sincronizar solicitud asociada en «Mis Solicitudes» a «Pagada»
      await sincronizarSolicitudPagada(cliente, cxp.id, usuario.id);
    });

    refrescar();
    return { estado: "ok", id: datos.id };
  } catch (error) {
    if (error instanceof ErrorPagoEfectivo) {
      return { estado: error.estado };
    }
    const mensaje = error instanceof Error ? error.message : "";
    if (mensaje.includes("supera el saldo")) return { estado: "supera_saldo" };
    if (mensaje.includes("no admite pagos")) return { estado: "no_admite" };
    if (mensaje.includes("está cerrada")) return { estado: "caja_cerrada" };
    const deCodigo = await errorDeCodigoSql(error);
    if (deCodigo) return deCodigo;
    return { estado: estadoDeError(error) };
  }
}

/**
 * Opción «Asiento» del formulario de pago: el asiento que saldría con la cuenta
 * de salida (banco o caja si formaPago === 'efectivo'), el monto y la tasa. No escribe nada.
 */
export async function asientoDePagoPrevio(
  id: string,
  cuenta: string,
  monto: string,
  tasa: string,
  formaPago = "transferencia",
): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.leer");
  const montoLimpio = montoValido(monto.trim());
  if (!esUuid(id) || !esUuid(cuenta) || !montoLimpio) throw new Error("Datos del pago no válidos.");
  const forma = esFormaPago(formaPago) ? formaPago : "transferencia";
  return vistaPreviaDePagoCxp(id, cuenta, montoLimpio, tasaValida(tasa.trim()), forma);
}

/** Opción «Asiento» de un pago ya hecho: el asiento real de su recibo de egreso. */
export async function asientoDePagoCxp(pagoId: string): Promise<VistaAsiento> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(pagoId)) throw new Error("Pago no válido.");
  const pago = await consultarUna<{ asiento_id: string | null }>(
    `SELECT r.asiento_id FROM contabilidad.pago p JOIN contabilidad.recibo r ON r.id = p.recibo_id WHERE p.id = $1`,
    [pagoId],
  );
  if (!pago?.asiento_id) throw new Error("El pago no tiene asiento.");
  return vistaDeAsientoContabilizado(pago.asiento_id);
}
