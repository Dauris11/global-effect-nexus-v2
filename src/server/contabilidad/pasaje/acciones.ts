"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { claveDenominacion, denominacionesDe, redondear, totalContado } from "@/lib/contabilidad/cajas";
import { esUuid, type Moneda } from "@/lib/contabilidad/formato";
import { enTransaccion, enTransaccionComo } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import type { DesgloseDenominacion } from "@/server/contabilidad/cajas/consultas";
import { contextoDe, debeAprobarOtro } from "@/server/contabilidad/sesion";

export type ErrorPasaje =
  | "no_permitido"
  | "mismo_usuario"
  | "datos_invalidos"
  | "no_encontrado"
  | "ya_entregado"
  | "sin_fondo_activo"
  | "ya_existe_fondo_activo"
  | "fondo_insuficiente"
  | "hay_pasajes_pendientes"
  | "caja_no_valida"
  | "caja_cerrada"
  | "banco_no_valido"
  | "saldo_caja_insuficiente"
  | "desglose_no_coincide"
  | "denominacion_insuficiente"
  | "cuenta_contable_faltante"
  | "periodo_cerrado"
  | "error";

export type ResultadoPasaje = { ok: true; id: string } | { ok: false; error: ErrorPasaje };

class ErrorOperacionPasaje extends Error {
  constructor(public readonly codigo: ErrorPasaje) {
    super(codigo);
  }
}

function refrescarRutas(): void {
  programarDespachoCorreo();
  revalidatePath("/[locale]/contabilidad/pasaje", "page");
  revalidatePath("/[locale]/contabilidad/cajas", "layout");
  revalidatePath("/[locale]/contabilidad/bancos", "layout");
  revalidatePath("/[locale]/contabilidad/asientos", "layout");
  revalidatePath("/[locale]/portal/estudiante/solicitudes", "page");
  revalidatePath("/[locale]/solicitudes", "page");
}

function normalizarDesglose(
  moneda: Moneda,
  entrada: readonly { denominacion: number; cantidad: number }[],
): DesgloseDenominacion[] {
  const permitidas = new Map(
    denominacionesDe(moneda).map((d) => [claveDenominacion(d.valor), d]),
  );
  const acumulado = new Map<number, DesgloseDenominacion>();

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

async function resolverCuentaPasaje(
  cliente: PoolClient,
  codigoTransaccion: "PAS_FONDO_ANTICIPO" | "PAS_GASTO_TRANSPORTE",
  codigoRespaldo: "1.1.2.1" | "5.2.4.2.4",
): Promise<string> {
  const { rows: [cod] } = await cliente.query<{ cuenta_id: string | null }>(
    `SELECT ct.cuenta_id
       FROM contabilidad.codigo_transaccion ct
       JOIN contabilidad.cuenta_contable cc ON cc.id = ct.cuenta_id
      WHERE ct.codigo = $1 AND cc.activa = true AND cc.admite_movimiento = true`,
    [codigoTransaccion],
  );
  if (cod?.cuenta_id) return cod.cuenta_id;

  const { rows: [cta] } = await cliente.query<{ id: string }>(
    `SELECT id
       FROM contabilidad.cuenta_contable
      WHERE codigo = $1 AND activa = true AND admite_movimiento = true`,
    [codigoRespaldo],
  );
  if (!cta?.id) throw new ErrorOperacionPasaje("cuenta_contable_faltante");
  return cta.id;
}

async function factorADop(cliente: PoolClient, moneda: Moneda, fecha: string): Promise<number> {
  if (moneda === "DOP") return 1;
  const { rows: [row] } = await cliente.query<{ tasa: string | null }>(
    `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
    [fecha],
  );
  const val = Number(row?.tasa ?? 0);
  if (!(val > 0)) throw new ErrorOperacionPasaje("datos_invalidos");
  return val;
}

function errorAEstado(error: unknown): ErrorPasaje {
  if (error instanceof ErrorOperacionPasaje) return error.codigo;
  const msg = error instanceof Error ? error.message : "";
  if (msg.includes("período contable está cerrado") || msg.includes("periodo cerrado")) {
    return "periodo_cerrado";
  }
  if (msg.includes("uq_fondo_pasaje_uno_activo")) {
    return "ya_existe_fondo_activo";
  }
  return "error";
}

// ---------------------------------------------------------------------------
// 1. Solicitar fondo de pasaje (estado inicial: "solicitado")
// ---------------------------------------------------------------------------

export async function solicitarFondoPasajeAction(datos: {
  monto: number;
  origen: "caja" | "banco";
  cajaId?: string | null;
  cuentaBancariaId?: string | null;
}): Promise<ResultadoPasaje> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }

  const monto = redondear(Number(datos.monto));
  if (!(monto > 0) || monto >= 1e10 || (datos.origen !== "caja" && datos.origen !== "banco")) {
    return { ok: false, error: "datos_invalidos" };
  }
  if (datos.origen === "caja" && !esUuid(datos.cajaId)) {
    return { ok: false, error: "caja_no_valida" };
  }
  if (datos.origen === "banco" && !esUuid(datos.cuentaBancariaId)) {
    return { ok: false, error: "banco_no_valido" };
  }

  try {
    const id = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      // No se puede tener más de un fondo activo ("en_fondo") simultáneamente
      const { rows: activos } = await cliente.query(
        `SELECT 1 FROM contabilidad.fondo_pasaje WHERE estado = 'en_fondo' LIMIT 1`,
      );
      if (activos.length > 0) {
        throw new ErrorOperacionPasaje("ya_existe_fondo_activo");
      }

      let moneda: Moneda = "DOP";
      if (datos.origen === "caja") {
        const { rows: [caja] } = await cliente.query<{
          moneda: Moneda;
          estado: string;
          tipo: string;
          abierta: boolean;
        }>(
          `SELECT moneda, estado, tipo, COALESCE(abierta, true) AS abierta
             FROM contabilidad.caja
            WHERE id = $1 AND eliminada_en IS NULL`,
          [datos.cajaId],
        );
        if (!caja || caja.estado !== "activa" || caja.tipo !== "caja") {
          throw new ErrorOperacionPasaje("caja_no_valida");
        }
        if (!caja.abierta) {
          throw new ErrorOperacionPasaje("caja_cerrada");
        }
        moneda = caja.moneda;
      } else {
        const { rows: [banco] } = await cliente.query<{ moneda: Moneda; estado: string }>(
          `SELECT moneda, estado FROM contabilidad.cuenta_bancaria WHERE id = $1`,
          [datos.cuentaBancariaId],
        );
        if (!banco || banco.estado !== "activa") {
          throw new ErrorOperacionPasaje("banco_no_valido");
        }
        moneda = banco.moneda;
      }

      const hoy = claveDia();
      const { rows: [creado] } = await cliente.query<{ id: string }>(
        `INSERT INTO contabilidad.fondo_pasaje
           (fecha, solicitado_por, origen, caja_id, cuenta_bancaria_id, moneda, monto, estado)
         VALUES ($1::date, $2, $3, $4, $5, $6, $7::numeric, 'solicitado')
         RETURNING id`,
        [
          hoy,
          usuario.id,
          datos.origen,
          datos.origen === "caja" ? datos.cajaId : null,
          datos.origen === "banco" ? datos.cuentaBancariaId : null,
          moneda,
          monto.toFixed(2),
        ],
      );
      return creado.id;
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "pasaje.fondo_solicitado",
      entidad: "fondo_pasaje",
      entidadId: id,
      datos: { monto, origen: datos.origen },
    });

    refrescarRutas();
    return { ok: true, id };
  } catch (error) {
    console.error("[pasaje] error solicitando fondo", error);
    return { ok: false, error: errorAEstado(error) };
  }
}

// ---------------------------------------------------------------------------
// 2. Rechazar solicitud de fondo desde Caja
// ---------------------------------------------------------------------------

export async function rechazarFondoPasajeAction(fondoId: string): Promise<ResultadoPasaje> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.aprobar")) {
    return { ok: false, error: "no_permitido" };
  }
  if (!esUuid(fondoId)) return { ok: false, error: "datos_invalidos" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [fondo] } = await cliente.query<{ estado: string }>(
        `SELECT estado FROM contabilidad.fondo_pasaje WHERE id = $1 FOR UPDATE`,
        [fondoId],
      );
      if (!fondo || fondo.estado !== "solicitado") {
        throw new ErrorOperacionPasaje("no_encontrado");
      }

      await cliente.query(
        `UPDATE contabilidad.fondo_pasaje
            SET estado = 'rechazado',
                rechazado_por = $2,
                rechazado_en = now()
          WHERE id = $1`,
        [fondoId, usuario.id],
      );
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "pasaje.fondo_rechazado",
      entidad: "fondo_pasaje",
      entidadId: fondoId,
      datos: {},
    });

    refrescarRutas();
    return { ok: true, id: fondoId };
  } catch (error) {
    console.error("[pasaje] error rechazando fondo", error);
    return { ok: false, error: errorAEstado(error) };
  }
}

// ---------------------------------------------------------------------------
// 3. Aprobar solicitud de fondo desde Caja (desglose + estado "en_fondo" + asiento)
// ---------------------------------------------------------------------------

export async function aprobarFondoPasajeAction(datos: {
  fondoId: string;
  desglose?: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoPasaje> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.aprobar")) {
    return { ok: false, error: "no_permitido" };
  }
  if (!esUuid(datos.fondoId)) return { ok: false, error: "datos_invalidos" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [fondo] } = await cliente.query<{
        id: string;
        numero: number;
        origen: "caja" | "banco";
        caja_id: string | null;
        cuenta_bancaria_id: string | null;
        moneda: Moneda;
        monto: string;
        estado: string;
        solicitado_por: string;
        solicitado_por_nombre: string;
      }>(
        `SELECT f.id, f.numero::int AS numero, f.origen, f.caja_id, f.cuenta_bancaria_id,
                f.moneda, f.monto::text AS monto, f.estado, f.solicitado_por, u.nombre AS solicitado_por_nombre
           FROM contabilidad.fondo_pasaje f
           JOIN public.usuario u ON u.id = f.solicitado_por
          WHERE f.id = $1
          FOR UPDATE OF f`,
        [datos.fondoId],
      );
      if (!fondo || fondo.estado !== "solicitado") {
        throw new ErrorOperacionPasaje("no_encontrado");
      }
      if (await debeAprobarOtro(usuario.id, fondo.solicitado_por)) {
        throw new ErrorOperacionPasaje("mismo_usuario");
      }

      const { rows: activos } = await cliente.query(
        `SELECT 1 FROM contabilidad.fondo_pasaje WHERE estado = 'en_fondo' LIMIT 1`,
      );
      if (activos.length > 0) {
        throw new ErrorOperacionPasaje("ya_existe_fondo_activo");
      }

      const hoy = claveDia();
      const monto = redondear(Number(fondo.monto));
      const factor = await factorADop(cliente, fondo.moneda, hoy);
      const montoDop = redondear(monto * factor);
      const cuentaAnticipoId = await resolverCuentaPasaje(
        cliente,
        "PAS_FONDO_ANTICIPO",
        "1.1.2.1",
      );
      const concepto = `Fondo de pasaje #${fondo.numero} · ${fondo.solicitado_por_nombre}`.slice(
        0,
        200,
      );

      let cuentaCreditoId: string | null = null;
      let cajaMovEgresoId: string | null = null;
      let movBancoId: string | null = null;

      if (fondo.origen === "caja") {
        if (!fondo.caja_id) throw new ErrorOperacionPasaje("caja_no_valida");

        const { rows: [caja] } = await cliente.query<{
          id: string;
          nombre: string;
          tipo: string;
          estado: string;
          abierta: boolean;
          moneda: Moneda;
          saldo_actual: string;
          cuenta_contable_id: string | null;
        }>(
          `SELECT id, nombre, tipo, estado, COALESCE(abierta, true) AS abierta,
                  moneda, saldo_actual::text AS saldo_actual, cuenta_contable_id
             FROM contabilidad.caja
            WHERE id = $1 AND eliminada_en IS NULL
            FOR UPDATE`,
          [fondo.caja_id],
        );
        if (!caja || caja.estado !== "activa" || caja.tipo !== "caja") {
          throw new ErrorOperacionPasaje("caja_no_valida");
        }
        if (!caja.abierta) throw new ErrorOperacionPasaje("caja_cerrada");
        if (redondear(Number(caja.saldo_actual)) < monto) {
          throw new ErrorOperacionPasaje("saldo_caja_insuficiente");
        }

        const desgloseLimpio = normalizarDesglose(caja.moneda, datos.desglose ?? []);
        const totalDesg = redondear(totalContado(desgloseLimpio));
        if (desgloseLimpio.length === 0 || Math.abs(totalDesg - monto) > 0.005) {
          throw new ErrorOperacionPasaje("desglose_no_coincide");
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
        for (const s of stockFilas) {
          disponiblePorClave.set(
            claveDenominacion(s.denominacion),
            Math.max(0, Math.trunc(Number(s.cantidad) || 0)),
          );
        }
        for (const item of desgloseLimpio) {
          const disp = disponiblePorClave.get(claveDenominacion(item.denominacion)) ?? 0;
          if (item.cantidad > disp) {
            throw new ErrorOperacionPasaje("denominacion_insuficiente");
          }
        }

        // Descontar de caja_desglose y poblar fondo_pasaje_desglose
        for (const item of desgloseLimpio) {
          const resUp = await cliente.query(
            `UPDATE contabilidad.caja_desglose
                SET cantidad = cantidad - $3, actualizado_en = now()
              WHERE caja_id = $1 AND denominacion = $2 AND cantidad >= $3`,
            [caja.id, item.denominacion, item.cantidad],
          );
          if (resUp.rowCount !== 1) {
            throw new ErrorOperacionPasaje("denominacion_insuficiente");
          }
          await cliente.query(
            `INSERT INTO contabilidad.fondo_pasaje_desglose
               (fondo_pasaje_id, denominacion, tipo, cantidad, actualizado_en)
             VALUES ($1, $2, $3, $4, now())
             ON CONFLICT (fondo_pasaje_id, denominacion)
             DO UPDATE SET cantidad = EXCLUDED.cantidad, actualizado_en = now()`,
            [fondo.id, item.denominacion, item.tipo, item.cantidad],
          );
        }

        await cliente.query(
          `UPDATE contabilidad.caja
              SET saldo_actual = saldo_actual - $2::numeric
            WHERE id = $1`,
          [caja.id, monto.toFixed(2)],
        );

        await cliente.query(`SELECT set_config('app.accion', 'crear', true)`);
        const { rows: [movRow] } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.caja_movimiento
             (numero, caja_id, fecha, periodo_id, tipo, monto, concepto,
              cuenta_contrapartida_id, desglose, estado, creado_por)
           VALUES (
             contabilidad.siguiente_numero('CJ'),
             $1, $2::date, contabilidad.periodo_para($2::date),
             'egreso', $3::numeric, $4, $5, $6::jsonb, 'pendiente', $7
           )
           RETURNING id`,
          [
            caja.id,
            hoy,
            monto.toFixed(2),
            concepto,
            cuentaAnticipoId,
            JSON.stringify(desgloseLimpio),
            usuario.id,
          ],
        );
        cajaMovEgresoId = movRow.id;
        cuentaCreditoId = caja.cuenta_contable_id;
      } else {
        if (!fondo.cuenta_bancaria_id) throw new ErrorOperacionPasaje("banco_no_valido");

        const { rows: [banco] } = await cliente.query<{
          id: string;
          estado: string;
          moneda: Moneda;
          cuenta_contable_id: string | null;
        }>(
          `SELECT id, estado, moneda, cuenta_contable_id
             FROM contabilidad.cuenta_bancaria
            WHERE id = $1
            FOR UPDATE`,
          [fondo.cuenta_bancaria_id],
        );
        if (!banco || banco.estado !== "activa") {
          throw new ErrorOperacionPasaje("banco_no_valido");
        }

        const { rows: [mbRow] } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.movimiento_bancario
             (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
              concepto, beneficiario, origen_tabla, origen_id, creado_por)
           VALUES (
             contabilidad.siguiente_numero('MB'), $1, contabilidad.periodo_para($2::date),
             $2::date, 'debito', $3::numeric, $4, $5::numeric, $6::numeric,
             $7, $8, 'fondo_pasaje', $9, $10
           )
           RETURNING id`,
          [
            banco.id,
            hoy,
            monto.toFixed(2),
            fondo.moneda,
            fondo.moneda === "USD" ? factor : null,
            montoDop.toFixed(2),
            concepto,
            fondo.solicitado_por_nombre,
            fondo.id,
            usuario.id,
          ],
        );
        movBancoId = mbRow.id;
        cuentaCreditoId = banco.cuenta_contable_id;
      }

      if (!cuentaCreditoId) throw new ErrorOperacionPasaje("cuenta_contable_faltante");

      // Asiento contable: Débito 1.1.2.1 (Anticipos/Fondos a Rendir) / Crédito Caja o Banco
      const lineas = [
        { cuenta_id: cuentaAnticipoId, debe: montoDop, descripcion: concepto },
        { cuenta_id: cuentaCreditoId, haber: montoDop, descripcion: concepto },
      ];
      const { rows: [asientoRow] } = await cliente.query<{ id: string }>(
        `SELECT contabilidad.crear_asiento(
           $1::date, $2, 'automatico', 'fondo_pasaje', $3::uuid, $4::jsonb
         ) AS id`,
        [hoy, concepto, fondo.id, JSON.stringify(lineas)],
      );

      await cliente.query(
        `UPDATE contabilidad.fondo_pasaje
            SET estado = 'en_fondo',
                aprobado_por = $2,
                aprobado_en = now(),
                asiento_apertura_id = $3,
                caja_movimiento_egreso_id = $4,
                movimiento_bancario_id = $5
          WHERE id = $1`,
        [fondo.id, usuario.id, asientoRow.id, cajaMovEgresoId, movBancoId],
      );
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "pasaje.fondo_aprobado",
      entidad: "fondo_pasaje",
      entidadId: datos.fondoId,
      datos: {},
    });

    refrescarRutas();
    return { ok: true, id: datos.fondoId };
  } catch (error) {
    console.error("[pasaje] error aprobando fondo", error);
    return { ok: false, error: errorAEstado(error) };
  }
}

// ---------------------------------------------------------------------------
// 4. Entregar pasaje con desglose de efectivo (actualiza Utilizado SIN asiento)
// ---------------------------------------------------------------------------

export async function entregarPasajeAction(datos: {
  id: string;
  montoEntregado: number;
  desglose: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoPasaje> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }

  const id = String(datos.id ?? "").trim();
  const montoNum = Number(datos.montoEntregado);
  if (
    !esUuid(id) ||
    !Number.isFinite(montoNum) ||
    montoNum <= 0 ||
    montoNum >= 1e10 ||
    !Array.isArray(datos.desglose)
  ) {
    return { ok: false, error: "datos_invalidos" };
  }
  const montoRedondeado = redondear(montoNum);

  try {
    await enTransaccion(async (cliente) => {
      const actual = await cliente.query<{
        id: string;
        folio: number;
        tipo: string;
        estado: string;
        titulo: string;
        moneda: Moneda;
        solicitante_id: string | null;
      }>(
        `SELECT id, folio::int AS folio, tipo, estado, titulo,
                COALESCE(moneda, 'DOP') AS moneda, solicitante_id
           FROM public.solicitud
          WHERE id = $1
          FOR UPDATE`,
        [id],
      );
      const sol = actual.rows[0];
      if (!sol || sol.tipo !== "PASAJE" || sol.estado === "cancelada" || sol.estado === "rechazada") {
        throw new ErrorOperacionPasaje("no_encontrado");
      }
      if (sol.estado === "entregado") {
        throw new ErrorOperacionPasaje("ya_entregado");
      }

      // Debe existir un fondo de pasaje activo ("en_fondo") con saldo disponible
      const { rows: [fondo] } = await cliente.query<{
        id: string;
        moneda: Moneda;
        monto: string;
        utilizado: string;
      }>(
        `SELECT id, moneda, monto::text AS monto, utilizado::text AS utilizado
           FROM contabilidad.fondo_pasaje
          WHERE estado = 'en_fondo'
          FOR UPDATE`,
      );
      if (!fondo) {
        throw new ErrorOperacionPasaje("sin_fondo_activo");
      }
      const disponibleFondo = redondear(Number(fondo.monto) - Number(fondo.utilizado));
      if (montoRedondeado > disponibleFondo + 0.005) {
        throw new ErrorOperacionPasaje("fondo_insuficiente");
      }

      const desgloseLimpio = normalizarDesglose(fondo.moneda, datos.desglose);
      const totalDesg = redondear(totalContado(desgloseLimpio));
      if (desgloseLimpio.length === 0 || Math.abs(totalDesg - montoRedondeado) > 0.005) {
        throw new ErrorOperacionPasaje("desglose_no_coincide");
      }

      // Si el fondo controla stock físico de billetes/monedas (origen Caja), validar y descontar
      const { rows: stockFondo } = await cliente.query<{
        denominacion: number;
        cantidad: number;
      }>(
        `SELECT denominacion::float8 AS denominacion, cantidad::int AS cantidad
           FROM contabilidad.fondo_pasaje_desglose
          WHERE fondo_pasaje_id = $1
          FOR UPDATE`,
        [fondo.id],
      );
      const totalUnidadesFondo = stockFondo.reduce((acc, s) => acc + (Number(s.cantidad) || 0), 0);
      if (totalUnidadesFondo > 0) {
        const dispMapa = new Map<number, number>();
        for (const s of stockFondo) {
          dispMapa.set(
            claveDenominacion(s.denominacion),
            Math.max(0, Math.trunc(Number(s.cantidad) || 0)),
          );
        }
        for (const item of desgloseLimpio) {
          const disp = dispMapa.get(claveDenominacion(item.denominacion)) ?? 0;
          if (item.cantidad > disp) {
            throw new ErrorOperacionPasaje("denominacion_insuficiente");
          }
        }
        for (const item of desgloseLimpio) {
          const resUp = await cliente.query(
            `UPDATE contabilidad.fondo_pasaje_desglose
                SET cantidad = cantidad - $3, actualizado_en = now()
              WHERE fondo_pasaje_id = $1 AND denominacion = $2 AND cantidad >= $3`,
            [fondo.id, item.denominacion, item.cantidad],
          );
          if (resUp.rowCount !== 1) {
            throw new ErrorOperacionPasaje("denominacion_insuficiente");
          }
        }
      }

      // Regla Etapa #3: NO genera asiento contable al entregar; solo actualiza Utilizado
      await cliente.query(
        `UPDATE contabilidad.fondo_pasaje
            SET utilizado = utilizado + $2::numeric
          WHERE id = $1`,
        [fondo.id, montoRedondeado.toFixed(2)],
      );

      await cliente.query(
        `UPDATE public.solicitud
            SET estado = 'entregado',
                monto_entregado = $2,
                entregado_por = $3,
                entregado_en = now(),
                fondo_pasaje_id = $4,
                desglose_entrega = $5::jsonb,
                resuelta_en = coalesce(resuelta_en, now())
          WHERE id = $1`,
        [id, montoRedondeado, usuario.id, fondo.id, JSON.stringify(desgloseLimpio)],
      );

      await cliente.query(
        `INSERT INTO public.solicitud_paso
           (solicitud_id, estado_anterior, estado_nuevo, usuario_id)
         VALUES ($1, $2, 'entregado', $3)`,
        [id, sol.estado, usuario.id],
      );

      if (sol.solicitante_id && sol.solicitante_id !== usuario.id) {
        const rolRes = await cliente.query<{ nombre: string }>(
          `SELECT r.nombre FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id WHERE u.id = $1`,
          [sol.solicitante_id],
        );
        const enlace =
          rolRes.rows[0]?.nombre === "estudiante"
            ? "/portal/estudiante/solicitudes"
            : "/solicitudes";
        await cliente.query(
          `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
           SELECT u.id, $2, 'entregado', 'solicitud', $3
             FROM public.usuario u
            WHERE u.id = $1 AND u.activo`,
          [sol.solicitante_id, `#${sol.folio} · ${sol.titulo}`, enlace],
        );
      }
    });
  } catch (error) {
    console.error("[pasaje] error confirmando entrega de pasaje", error);
    return { ok: false, error: errorAEstado(error) };
  }

  await registrar({
    usuarioId: usuario.id,
    accion: "pasaje.entregado",
    entidad: "solicitud",
    entidadId: id,
    datos: { monto_entregado: montoRedondeado },
  });

  refrescarRutas();
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// 5. Rechazar solicitud de pasaje desde la ventana de entrega
// ---------------------------------------------------------------------------

export async function rechazarPasajeAction(id: string): Promise<ResultadoPasaje> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }
  if (!esUuid(id)) return { ok: false, error: "datos_invalidos" };

  try {
    await enTransaccion(async (cliente) => {
      const { rows: [sol] } = await cliente.query<{
        id: string;
        folio: number;
        tipo: string;
        estado: string;
        titulo: string;
        solicitante_id: string | null;
      }>(
        `SELECT id, folio::int AS folio, tipo, estado, titulo, solicitante_id
           FROM public.solicitud
          WHERE id = $1
          FOR UPDATE`,
        [id],
      );
      if (!sol || sol.tipo !== "PASAJE" || sol.estado === "cancelada" || sol.estado === "rechazada") {
        throw new ErrorOperacionPasaje("no_encontrado");
      }
      if (sol.estado === "entregado") {
        throw new ErrorOperacionPasaje("ya_entregado");
      }

      await cliente.query(
        `UPDATE public.solicitud
            SET estado = 'rechazada',
                resuelta_en = now()
          WHERE id = $1`,
        [id],
      );

      await cliente.query(
        `INSERT INTO public.solicitud_paso
           (solicitud_id, estado_anterior, estado_nuevo, usuario_id)
         VALUES ($1, $2, 'rechazada', $3)`,
        [id, sol.estado, usuario.id],
      );

      if (sol.solicitante_id && sol.solicitante_id !== usuario.id) {
        const rolRes = await cliente.query<{ nombre: string }>(
          `SELECT r.nombre FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id WHERE u.id = $1`,
          [sol.solicitante_id],
        );
        const enlace =
          rolRes.rows[0]?.nombre === "estudiante"
            ? "/portal/estudiante/solicitudes"
            : "/solicitudes";
        await cliente.query(
          `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
           SELECT u.id, $2, 'rechazada', 'solicitud', $3
             FROM public.usuario u
            WHERE u.id = $1 AND u.activo`,
          [sol.solicitante_id, `#${sol.folio} · ${sol.titulo}`, enlace],
        );
      }
    });
  } catch (error) {
    console.error("[pasaje] error rechazando solicitud de pasaje", error);
    return { ok: false, error: errorAEstado(error) };
  }

  await registrar({
    usuarioId: usuario.id,
    accion: "pasaje.rechazado",
    entidad: "solicitud",
    entidadId: id,
    datos: {},
  });

  refrescarRutas();
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// 6. Cierre de fondo de pasaje (reintegro a Caja + asiento cierre + Historial)
// ---------------------------------------------------------------------------

export async function cerrarFondoPasajeAction(datos: {
  fondoId: string;
  cajaDestinoId?: string | null;
  desglose?: { denominacion: number; cantidad: number }[];
}): Promise<ResultadoPasaje> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }
  if (!esUuid(datos.fondoId)) return { ok: false, error: "datos_invalidos" };

  try {
    await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const { rows: [fondo] } = await cliente.query<{
        id: string;
        numero: number;
        origen: "caja" | "banco";
        caja_id: string | null;
        moneda: Moneda;
        monto: string;
        utilizado: string;
        estado: string;
      }>(
        `SELECT id, numero::int AS numero, origen, caja_id, moneda,
                monto::text AS monto, utilizado::text AS utilizado, estado
           FROM contabilidad.fondo_pasaje
          WHERE id = $1
          FOR UPDATE`,
        [datos.fondoId],
      );
      if (!fondo || fondo.estado !== "en_fondo") {
        throw new ErrorOperacionPasaje("sin_fondo_activo");
      }

      // Bloquear si existe cualquier solicitud de pasaje pendiente
      const { rows: [pend] } = await cliente.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
           FROM public.solicitud
          WHERE tipo = 'PASAJE'
            AND estado NOT IN ('entregado', 'cancelada', 'rechazada')
            AND COALESCE(en_historial_pasaje, FALSE) = FALSE`,
      );
      if ((pend?.total ?? 0) > 0) {
        throw new ErrorOperacionPasaje("hay_pasajes_pendientes");
      }

      const hoy = claveDia();
      const montoTotal = redondear(Number(fondo.monto));
      const utilizado = redondear(Number(fondo.utilizado));
      const sobrante = redondear(montoTotal - utilizado);

      const cuentaAnticipoId = await resolverCuentaPasaje(
        cliente,
        "PAS_FONDO_ANTICIPO",
        "1.1.2.1",
      );
      const cuentaGastoId = await resolverCuentaPasaje(
        cliente,
        "PAS_GASTO_TRANSPORTE",
        "5.2.4.2.4",
      );

      const factor = await factorADop(cliente, fondo.moneda, hoy);
      const montoDop = redondear(montoTotal * factor);
      const utilizadoDop = redondear(utilizado * factor);
      const sobranteDop = redondear(montoDop - utilizadoDop);

      const lineas: { cuenta_id: string; debe?: number; haber?: number; descripcion: string }[] = [];
      const conceptoCierre = `Cierre fondo de pasaje #${fondo.numero}`;

      if (utilizadoDop > 0) {
        lineas.push({
          cuenta_id: cuentaGastoId,
          debe: utilizadoDop,
          descripcion: `Gasto en pasajes · Fondo #${fondo.numero}`,
        });
      }

      let cajaDestinoIdFinal: string | null = null;
      let cajaMovIngresoId: string | null = null;

      if (sobrante > 0.005) {
        const targetCajaId =
          datos.cajaDestinoId && esUuid(datos.cajaDestinoId)
            ? datos.cajaDestinoId
            : fondo.caja_id;
        if (!targetCajaId) throw new ErrorOperacionPasaje("caja_no_valida");

        const { rows: [cajaDestino] } = await cliente.query<{
          id: string;
          nombre: string;
          tipo: string;
          estado: string;
          abierta: boolean;
          moneda: Moneda;
          cuenta_contable_id: string | null;
        }>(
          `SELECT id, nombre, tipo, estado, COALESCE(abierta, true) AS abierta,
                  moneda, cuenta_contable_id
             FROM contabilidad.caja
            WHERE id = $1 AND eliminada_en IS NULL
            FOR UPDATE`,
          [targetCajaId],
        );
        if (!cajaDestino || cajaDestino.estado !== "activa" || cajaDestino.tipo !== "caja") {
          throw new ErrorOperacionPasaje("caja_no_valida");
        }
        if (!cajaDestino.abierta) throw new ErrorOperacionPasaje("caja_cerrada");
        if (cajaDestino.moneda !== fondo.moneda) {
          throw new ErrorOperacionPasaje("caja_no_valida");
        }
        if (!cajaDestino.cuenta_contable_id) {
          throw new ErrorOperacionPasaje("cuenta_contable_faltante");
        }

        const desgloseLimpio = normalizarDesglose(cajaDestino.moneda, datos.desglose ?? []);
        const totalDesg = redondear(totalContado(desgloseLimpio));
        if (desgloseLimpio.length === 0 || Math.abs(totalDesg - sobrante) > 0.005) {
          throw new ErrorOperacionPasaje("desglose_no_coincide");
        }

        // Sumar efectivo sobrante a caja_desglose y saldo_actual de Caja
        for (const item of desgloseLimpio) {
          await cliente.query(
            `INSERT INTO contabilidad.caja_desglose
               (caja_id, denominacion, tipo, cantidad, actualizado_en)
             VALUES ($1, $2, $3, $4, now())
             ON CONFLICT (caja_id, denominacion)
             DO UPDATE SET cantidad = contabilidad.caja_desglose.cantidad + EXCLUDED.cantidad,
                           actualizado_en = now()`,
            [cajaDestino.id, item.denominacion, item.tipo, item.cantidad],
          );
        }

        await cliente.query(
          `UPDATE contabilidad.caja
              SET saldo_actual = saldo_actual + $2::numeric,
                  desglose_configurado = true
            WHERE id = $1`,
          [cajaDestino.id, sobrante.toFixed(2)],
        );

        await cliente.query(`SELECT set_config('app.accion', 'crear', true)`);
        const { rows: [movIng] } = await cliente.query<{ id: string }>(
          `INSERT INTO contabilidad.caja_movimiento
             (numero, caja_id, fecha, periodo_id, tipo, monto, concepto,
              cuenta_contrapartida_id, desglose, estado, creado_por)
           VALUES (
             contabilidad.siguiente_numero('CJ'),
             $1, $2::date, contabilidad.periodo_para($2::date),
             'ingreso', $3::numeric, $4, $5, $6::jsonb, 'pendiente', $7
           )
           RETURNING id`,
          [
            cajaDestino.id,
            hoy,
            sobrante.toFixed(2),
            `Reintegro cierre fondo de pasaje #${fondo.numero}`,
            cuentaAnticipoId,
            JSON.stringify(desgloseLimpio),
            usuario.id,
          ],
        );
        cajaMovIngresoId = movIng.id;
        cajaDestinoIdFinal = cajaDestino.id;

        lineas.push({
          cuenta_id: cajaDestino.cuenta_contable_id,
          debe: sobranteDop,
          descripcion: `Reintegro a ${cajaDestino.nombre} · Fondo #${fondo.numero}`,
        });
      }

      // Crédito: 1.1.2.1 (Anticipos a Empleados y Fondos a Rendir) por el total del fondo
      lineas.push({
        cuenta_id: cuentaAnticipoId,
        haber: montoDop,
        descripcion: conceptoCierre,
      });

      const { rows: [asientoCierre] } = await cliente.query<{ id: string }>(
        `SELECT contabilidad.crear_asiento(
           $1::date, $2, 'automatico', 'fondo_pasaje', $3::uuid, $4::jsonb
         ) AS id`,
        [hoy, conceptoCierre, fondo.id, JSON.stringify(lineas)],
      );

      // Limpiar inventario físico del fondo cerrado
      await cliente.query(
        `UPDATE contabilidad.fondo_pasaje_desglose
            SET cantidad = 0, actualizado_en = now()
          WHERE fondo_pasaje_id = $1`,
        [fondo.id],
      );

      await cliente.query(
        `UPDATE contabilidad.fondo_pasaje
            SET estado = 'cerrado',
                cerrado_por = $2,
                cerrado_en = now(),
                caja_cierre_id = $3,
                asiento_cierre_id = $4,
                caja_movimiento_ingreso_id = $5
          WHERE id = $1`,
        [fondo.id, usuario.id, cajaDestinoIdFinal, asientoCierre.id, cajaMovIngresoId],
      );

      // Mover los pasajes entregados al Historial
      await cliente.query(
        `UPDATE public.solicitud
            SET en_historial_pasaje = TRUE
          WHERE tipo = 'PASAJE'
            AND estado = 'entregado'
            AND COALESCE(en_historial_pasaje, FALSE) = FALSE`,
      );
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "pasaje.fondo_cerrado",
      entidad: "fondo_pasaje",
      entidadId: datos.fondoId,
      datos: {},
    });

    refrescarRutas();
    return { ok: true, id: datos.fondoId };
  } catch (error) {
    console.error("[pasaje] error cerrando fondo", error);
    return { ok: false, error: errorAEstado(error) };
  }
}
