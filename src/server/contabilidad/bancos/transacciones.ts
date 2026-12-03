"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { esFechaIso, esUuid, numeroDocumento } from "@/lib/contabilidad/formato";
import type { DatosComprobanteBanco } from "@/lib/contabilidad/imprimir-comprobante-banco";
import { armarVista, type LineaVista, type VistaAsiento } from "@/lib/contabilidad/vista-asiento";
import { consultar, enTransaccionComo } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { contextoDe, estadoDeError } from "@/server/contabilidad/sesion";

export type TipoTransaccionBanco = "ingreso" | "egreso";

export type CuentaContrapartidaBanco = {
  id: string;
  codigo: string;
  nombre: string;
};

export type ImpuestoTransferenciaConfig = {
  id: string;
  nombre: string;
  formatoValor: "porcentaje" | "monto_fijo";
  valor: number;
  cuentaId: string;
  cuentaCodigo: string;
  cuentaNombre: string;
};

export type InputTransaccionBanco = {
  cuentaBancoId: string;
  tipo: TipoTransaccionBanco;
  cuentaContrapartidaId: string;
  concepto: string;
  referencia?: string;
  monto: number;
  comision?: number;
  contieneImpuesto: boolean;
  fecha: string;
};

export type ResultadoTransaccionBanco =
  | { ok: true; id: string; comprobante: DatosComprobanteBanco }
  | { ok: false; error: string };

function redondear(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * Carga las cuentas permitidas para Ingreso y Egreso (usando los mismos checks
 * `agregar_a_caja_ingreso` y `agregar_a_caja_egreso` de Caja General) y el
 * parámetro legal de impuesto por transferencia.
 */
export async function cargarOpcionesTransaccionBanco(): Promise<{
  cuentasIngreso: CuentaContrapartidaBanco[];
  cuentasEgreso: CuentaContrapartidaBanco[];
  impuestoTransferencia: ImpuestoTransferenciaConfig | null;
}> {
  await requerirPermiso("contabilidad.leer");

  const [cuentasIngreso, cuentasEgreso, impuestos] = await Promise.all([
    consultar<CuentaContrapartidaBanco>(
      `SELECT id, codigo, nombre
         FROM contabilidad.cuenta_contable
        WHERE activa = true
          AND admite_movimiento = true
          AND agregar_a_caja_ingreso = true
        ORDER BY contabilidad.clave_codigo(codigo)`,
    ),
    consultar<CuentaContrapartidaBanco>(
      `SELECT id, codigo, nombre
         FROM contabilidad.cuenta_contable
        WHERE activa = true
          AND admite_movimiento = true
          AND agregar_a_caja_egreso = true
        ORDER BY contabilidad.clave_codigo(codigo)`,
    ),
    consultar<{
      id: string;
      nombre: string;
      formato_valor: "porcentaje" | "monto_fijo" | null;
      valor: string | null;
      cuenta_id: string | null;
      cuenta_codigo: string | null;
      cuenta_nombre: string | null;
    }>(
      `SELECT ic.id,
              ic.nombre,
              ic.formato_valor,
              ic.valor::text AS valor,
              ic.cuenta_id,
              cc.codigo AS cuenta_codigo,
              cc.nombre AS cuenta_nombre
         FROM contabilidad.impuesto_cargo ic
         JOIN contabilidad.cuenta_contable cc ON cc.id = ic.cuenta_id
        WHERE ic.proposito = 'transferencia'
          AND ic.tipo_valor = 'fijo'
          AND ic.activo = true
          AND cc.activa = true
          AND cc.admite_movimiento = true
        ORDER BY ic.creado_en ASC
        LIMIT 1`,
    ),
  ]);

  const imp = impuestos[0];
  const impuestoTransferencia: ImpuestoTransferenciaConfig | null =
    imp && imp.cuenta_id && imp.cuenta_codigo && imp.cuenta_nombre && imp.valor !== null
      ? {
          id: imp.id,
          nombre: imp.nombre,
          formatoValor: imp.formato_valor === "monto_fijo" ? "monto_fijo" : "porcentaje",
          valor: Number(imp.valor),
          cuentaId: imp.cuenta_id,
          cuentaCodigo: imp.cuenta_codigo,
          cuentaNombre: imp.cuenta_nombre,
        }
      : null;

  return { cuentasIngreso, cuentasEgreso, impuestoTransferencia };
}

type PlanTransaccion = {
  banco: {
    id: string;
    nombre: string;
    moneda: "DOP" | "USD";
    cuentaContableId: string;
    cuentaCodigo: string;
    cuentaNombre: string;
  };
  contra: {
    id: string;
    codigo: string;
    nombre: string;
  };
  tasa: number | null;
  monto: number;
  comision: number;
  impuesto: number;
  montoDop: number;
  comisionDop: number;
  impuestoDop: number;
  lineasAsiento: Array<{
    cuenta_id: string;
    debe?: number;
    haber?: number;
    descripcion: string;
  }>;
  lineasVista: LineaVista[];
  problemas: { clave: "codigo_sin_cuenta" | "cuenta_inactiva" | "monto_invalido" | "otro"; codigo?: string; detalle?: string }[];
};

async function armarPlanTransaccionBanco(
  cliente: PoolClient,
  input: InputTransaccionBanco,
): Promise<PlanTransaccion | null> {
  const monto = redondear(Number(input.monto));
  const comision = Math.max(0, redondear(Number(input.comision ?? 0)));
  const concepto = String(input.concepto ?? "").trim().slice(0, 200) || (input.tipo === "ingreso" ? "Ingreso bancario" : "Egreso bancario");

  if (!esUuid(input.cuentaBancoId) || !esUuid(input.cuentaContrapartidaId) || !esFechaIso(input.fecha) || !(monto > 0)) {
    return null;
  }

  const { rows: [banco] } = await cliente.query<{
    id: string;
    nombre: string;
    moneda: "DOP" | "USD";
    estado: string;
    cuenta_contable_id: string;
    cuenta_codigo: string;
    cuenta_nombre: string;
  }>(
    `SELECT cb.id,
            cb.nombre,
            cb.moneda,
            cb.estado,
            cc.id AS cuenta_contable_id,
            cc.codigo AS cuenta_codigo,
            cc.nombre AS cuenta_nombre
       FROM contabilidad.cuenta_bancaria cb
       JOIN contabilidad.cuenta_contable cc ON cc.id = cb.cuenta_contable_id
      WHERE cb.id = $1::uuid
        AND cb.estado = 'activa'
        AND cc.activa = true`,
    [input.cuentaBancoId],
  );
  if (!banco) return null;

  const colCheck = input.tipo === "ingreso" ? "agregar_a_caja_ingreso" : "agregar_a_caja_egreso";
  const { rows: [contra] } = await cliente.query<{
    id: string;
    codigo: string;
    nombre: string;
  }>(
    `SELECT id, codigo, nombre
       FROM contabilidad.cuenta_contable
      WHERE id = $1::uuid
        AND activa = true
        AND admite_movimiento = true
        AND ${colCheck} = true`,
    [input.cuentaContrapartidaId],
  );
  if (!contra) return null;

  let tasa: number | null = null;
  if (banco.moneda === "USD") {
    const { rows: [tasaRow] } = await cliente.query<{ tasa: string | null }>(
      `SELECT contabilidad.tasa_referencia($1::date)::text AS tasa`,
      [input.fecha],
    );
    if (!tasaRow?.tasa) return null;
    tasa = Number(tasaRow.tasa);
  }
  const aDop = (v: number) => (tasa ? redondear(v * tasa) : redondear(v));

  const problemas: PlanTransaccion["problemas"] = [];

  // Cuenta de comisión bancaria (si comision > 0)
  let cuentaComision: { id: string; codigo: string; nombre: string } | null = null;
  if (comision > 0) {
    const { rows: [icCom] } = await cliente.query<{ id: string; codigo: string; nombre: string }>(
      `SELECT cc.id, cc.codigo, cc.nombre
         FROM contabilidad.impuesto_cargo ic
         JOIN contabilidad.cuenta_contable cc ON cc.id = ic.cuenta_id
        WHERE ic.proposito = 'transferencia'
          AND ic.tipo_valor = 'variable'
          AND ic.activo = true
          AND cc.activa = true
          AND cc.admite_movimiento = true
        ORDER BY ic.creado_en ASC
        LIMIT 1`,
    );
    if (icCom) {
      cuentaComision = icCom;
    } else {
      const { rows: [ctCom] } = await cliente.query<{ id: string; codigo: string; nombre: string }>(
        `SELECT cc.id, cc.codigo, cc.nombre
           FROM contabilidad.codigo_transaccion ct
           JOIN contabilidad.cuenta_contable cc ON cc.id = ct.cuenta_id
          WHERE ct.codigo = 'BAN_TRANSFER_TARIFA'
            AND cc.activa = true
            AND cc.admite_movimiento = true
          LIMIT 1`,
      );
      cuentaComision = ctCom ?? null;
    }
    if (!cuentaComision) {
      problemas.push({ clave: "codigo_sin_cuenta", codigo: "BAN_TRANSFER_TARIFA" });
    }
  }

  // Impuesto por transferencia (si contieneImpuesto = true)
  let impuesto = 0;
  let cuentaImpuesto: { id: string; codigo: string; nombre: string; nombreCargo: string } | null = null;
  if (input.contieneImpuesto) {
    const { rows: [icImp] } = await cliente.query<{
      nombre: string;
      formato_valor: string | null;
      valor: string | null;
      id: string;
      codigo: string;
      cuenta_nombre: string;
    }>(
      `SELECT ic.nombre,
              ic.formato_valor,
              ic.valor::text AS valor,
              cc.id,
              cc.codigo,
              cc.nombre AS cuenta_nombre
         FROM contabilidad.impuesto_cargo ic
         JOIN contabilidad.cuenta_contable cc ON cc.id = ic.cuenta_id
        WHERE ic.proposito = 'transferencia'
          AND ic.tipo_valor = 'fijo'
          AND ic.activo = true
          AND cc.activa = true
          AND cc.admite_movimiento = true
        ORDER BY ic.creado_en ASC
        LIMIT 1`,
    );
    if (icImp && icImp.valor !== null) {
      const val = Number(icImp.valor);
      impuesto =
        icImp.formato_valor === "monto_fijo" ? redondear(val) : redondear((monto * val) / 100);
      cuentaImpuesto = {
        id: icImp.id,
        codigo: icImp.codigo,
        nombre: icImp.cuenta_nombre,
        nombreCargo: icImp.nombre,
      };
    }
  }

  const montoDop = aDop(monto);
  const comisionDop = aDop(comision);
  const impuestoDop = aDop(impuesto);

  const lineasAsiento: PlanTransaccion["lineasAsiento"] = [];
  const lineasVista: LineaVista[] = [];

  const agregarDebe = (cta: { id: string; codigo: string; nombre: string }, valor: number, desc: string) => {
    if (!(valor > 0)) return;
    lineasAsiento.push({ cuenta_id: cta.id, debe: valor, descripcion: desc });
    lineasVista.push({ cuentaCodigo: cta.codigo, cuentaNombre: cta.nombre, descripcion: desc, debe: valor, haber: 0 });
  };
  const agregarHaber = (cta: { id: string; codigo: string; nombre: string }, valor: number, desc: string) => {
    if (!(valor > 0)) return;
    lineasAsiento.push({ cuenta_id: cta.id, haber: valor, descripcion: desc });
    lineasVista.push({ cuentaCodigo: cta.codigo, cuentaNombre: cta.nombre, descripcion: desc, debe: 0, haber: valor });
  };

  const ctaBanco = {
    id: banco.cuenta_contable_id,
    codigo: banco.cuenta_codigo,
    nombre: banco.cuenta_nombre,
  };

  // Partida principal:
  //   - Ingreso: Débito Banco (aumenta banco) / Crédito Contrapartida (disminuye CxC o aumenta Ingreso)
  //   - Egreso:  Débito Contrapartida (aumenta Gasto/Activo o disminuye Pasivo) / Crédito Banco (disminuye banco)
  if (input.tipo === "ingreso") {
    agregarDebe(ctaBanco, montoDop, concepto);
    agregarHaber(contra, montoDop, concepto);
  } else {
    agregarDebe(contra, montoDop, concepto);
    agregarHaber(ctaBanco, montoDop, concepto);
  }

  // Cargos bancarios opcionales (siempre salen del banco: Débito gasto / Crédito banco)
  if (comisionDop > 0 && cuentaComision) {
    const descCom = `Comisión bancaria · ${concepto}`.slice(0, 200);
    agregarDebe(cuentaComision, comisionDop, descCom);
    agregarHaber(ctaBanco, comisionDop, descCom);
  }
  if (impuestoDop > 0 && cuentaImpuesto) {
    // Usar el nombre exacto del impuesto/cargo para que el gasto quede contabilizado
    // y no aparezca como partida pendiente en el lado libro de la conciliación bancaria.
    const descImp = cuentaImpuesto.nombreCargo;
    agregarDebe(cuentaImpuesto, impuestoDop, descImp);
    agregarHaber(ctaBanco, impuestoDop, descImp);
  }

  return {
    banco: {
      id: banco.id,
      nombre: banco.nombre,
      moneda: banco.moneda,
      cuentaContableId: banco.cuenta_contable_id,
      cuentaCodigo: banco.cuenta_codigo,
      cuentaNombre: banco.cuenta_nombre,
    },
    contra,
    tasa,
    monto,
    comision,
    impuesto,
    montoDop,
    comisionDop,
    impuestoDop,
    lineasAsiento,
    lineasVista,
    problemas,
  };
}

/** Vista previa del asiento contable para el botón «Asiento» dentro de Ingreso/Egreso bancario. */
export async function previsualizarAsientoTransaccionBancoAction(
  input: InputTransaccionBanco,
): Promise<VistaAsiento> {
  const usuario = await requerirPermiso("contabilidad.leer");
  try {
    return await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const plan = await armarPlanTransaccionBanco(cliente, input);
      if (!plan) {
        return armarVista([], [], { estado: "previa", fecha: input.fecha || undefined });
      }
      const desc = `${input.tipo === "ingreso" ? "Ingreso" : "Egreso"} ${plan.banco.nombre} · ${input.concepto?.trim() || ""}`.trim();
      return armarVista(plan.lineasVista, plan.problemas, {
        estado: "previa",
        fecha: input.fecha,
        descripcion: desc,
      });
    });
  } catch {
    return armarVista([], [{ clave: "otro", detalle: "No se pudo calcular la vista previa." }], {
      estado: "previa",
    });
  }
}

/**
 * Registra un Ingreso o Egreso bancario contra una cuenta contable permitida,
 * con Comisión opcional, Impuesto por transferencia opcional (activo por defecto),
 * Referencia opcional, movimiento(s) en libro de banco y asiento contable automático.
 */
export async function registrarTransaccionBancoAction(
  input: InputTransaccionBanco,
): Promise<ResultadoTransaccionBanco> {
  const usuario = await requerirUsuario();
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) {
    return { ok: false, error: "no_permitido" };
  }

  const concepto = String(input.concepto ?? "").trim().slice(0, 200);
  const referencia = String(input.referencia ?? "").trim().slice(0, 120) || null;
  if (concepto.length < 2) return { ok: false, error: "datos_invalidos" };

  try {
    const resultado = await enTransaccionComo(await contextoDe(usuario), async (cliente) => {
      const plan = await armarPlanTransaccionBanco(cliente, input);
      if (!plan) throw new Error("datos_invalidos");
      if (plan.problemas.length > 0) throw new Error("codigo_sin_cuenta");

      await fijarAccion(cliente, "crear", `${input.tipo === "ingreso" ? "Ingreso" : "Egreso"} bancario`);

      const tipoMov = input.tipo === "ingreso" ? "deposito" : "transferencia_enviada";

      const { rows: [movRow] } = await cliente.query<{ id: string; numero: string }>(
        `INSERT INTO contabilidad.movimiento_bancario
           (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
            concepto, referencia, estado, creado_por)
         VALUES (
           contabilidad.siguiente_numero('MB'),
           $1::uuid, contabilidad.periodo_para($2::date), $2::date, $3, $4::numeric,
           $5, $6::numeric, $7::numeric, $8, $9, 'vigente', $10::uuid
         )
         RETURNING id, numero::text AS numero`,
        [
          plan.banco.id,
          input.fecha,
          tipoMov,
          plan.monto.toFixed(2),
          plan.banco.moneda,
          plan.tasa,
          plan.montoDop.toFixed(2),
          concepto,
          referencia,
          usuario.id,
        ],
      );

      // Vincular origen del movimiento a sí mismo para que el visor de asiento del libro de banco lo encuentre
      await cliente.query(
        `UPDATE contabilidad.movimiento_bancario
            SET origen_tabla = 'movimiento_bancario',
                origen_id = id
          WHERE id = $1::uuid`,
        [movRow.id],
      );

      // Si hubo comisión o impuesto por transferencia, registrar el débito bancario en libro de banco
      const totalCargos = redondear(plan.comision + plan.impuesto);
      const totalCargosDop = redondear(plan.comisionDop + plan.impuestoDop);
      if (totalCargos > 0) {
        await cliente.query(
          `INSERT INTO contabilidad.movimiento_bancario
             (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, tasa, monto_dop,
              concepto, referencia, estado, origen_tabla, origen_id, creado_por)
           VALUES (
             contabilidad.siguiente_numero('MB'),
             $1::uuid, contabilidad.periodo_para($2::date), $2::date, 'comision', $3::numeric,
             $4, $5::numeric, $6::numeric, $7, $8, 'vigente', 'movimiento_bancario', $9::uuid, $10::uuid
           )`,
          [
            plan.banco.id,
            input.fecha,
            totalCargos.toFixed(2),
            plan.banco.moneda,
            plan.tasa,
            totalCargosDop.toFixed(2),
            `Comisión / impuesto transferencia · ${concepto}`.slice(0, 200),
            referencia,
            movRow.id,
            usuario.id,
          ],
        );
      }

      // Asiento contable automático ligado al movimiento bancario
      await cliente.query(
        `SELECT contabilidad.crear_asiento(
           $1::date, $2, 'automatico', 'movimiento_bancario', $3::uuid, $4::jsonb
         )`,
        [
          input.fecha,
          `${input.tipo === "ingreso" ? "Ingreso" : "Egreso"} ${plan.banco.nombre} · ${concepto}`.slice(0, 200),
          movRow.id,
          JSON.stringify(plan.lineasAsiento),
        ],
      );

      const comprobante: DatosComprobanteBanco = {
        id: movRow.id,
        numero: numeroDocumento("MB", movRow.numero),
        tipo: input.tipo,
        bancoNombre: plan.banco.nombre,
        moneda: plan.banco.moneda,
        fechaIso: input.fecha,
        tipoCuentaCodigo: plan.contra.codigo,
        tipoCuentaNombre: plan.contra.nombre,
        monto: plan.monto,
        comision: plan.comision,
        impuesto: plan.impuesto,
        referencia,
        concepto,
        realizadoPor: usuario.nombre,
      };

      return { id: movRow.id, comprobante };
    });

    revalidatePath("/[locale]/contabilidad/bancos", "layout");
    revalidatePath("/[locale]/contabilidad/asientos", "layout");
    revalidatePath("/[locale]/contabilidad/libros", "layout");
    return { ok: true, id: resultado.id, comprobante: resultado.comprobante };
  } catch (error) {
    if (error instanceof Error && (error.message === "datos_invalidos" || error.message === "codigo_sin_cuenta")) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: estadoDeError(error) };
  }
}

/**
 * Lista el histórico de ingresos y egresos registrados desde el banco
 * contra cuentas contables, junto con los datos necesarios para reimprimir
 * el comprobante simple en blanco y negro.
 */
export async function listarHistoricoTransaccionesBancoAction(
  cuentaBancoId: string,
): Promise<DatosComprobanteBanco[]> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(cuentaBancoId)) return [];

  const filas = await consultar<{
    id: string;
    numero: string;
    tipo_mov: string;
    banco_nombre: string;
    moneda: "DOP" | "USD";
    fecha: string;
    monto: string;
    tasa: string | null;
    referencia: string | null;
    concepto: string;
    realizado_por: string | null;
    contra_codigo: string | null;
    contra_nombre: string | null;
    comision_dop: string;
    impuesto_dop: string;
  }>(
    `SELECT mb.id,
            mb.numero::text AS numero,
            mb.tipo AS tipo_mov,
            cb.nombre AS banco_nombre,
            mb.moneda,
            to_char(mb.fecha, 'YYYY-MM-DD') AS fecha,
            mb.monto::text AS monto,
            mb.tasa::text AS tasa,
            mb.referencia,
            mb.concepto,
            u.nombre AS realizado_por,
            contra.codigo AS contra_codigo,
            contra.nombre AS contra_nombre,
            COALESCE(cargos.comision_dop, 0)::text AS comision_dop,
            COALESCE(cargos.impuesto_dop, 0)::text AS impuesto_dop
       FROM contabilidad.movimiento_bancario mb
       JOIN contabilidad.cuenta_bancaria cb ON cb.id = mb.cuenta_id
  LEFT JOIN public.usuario u ON u.id = mb.creado_por
  LEFT JOIN LATERAL (
        SELECT a.id
          FROM contabilidad.asiento a
         WHERE a.origen_tabla = 'movimiento_bancario'
           AND a.origen_id = mb.id
           AND a.anulado = false
         ORDER BY a.creado_en DESC
         LIMIT 1
       ) asnt ON true
  LEFT JOIN LATERAL (
        SELECT l.id AS linea_id, cc.codigo, cc.nombre
          FROM contabilidad.asiento_linea l
          JOIN contabilidad.cuenta_contable cc ON cc.id = l.cuenta_id
         WHERE l.asiento_id = asnt.id
           AND l.cuenta_id <> cb.cuenta_contable_id
           AND (
             (mb.tipo = 'deposito' AND l.haber > 0)
             OR (mb.tipo <> 'deposito' AND l.debe > 0)
           )
         ORDER BY (CASE WHEN mb.tipo = 'deposito' THEN l.haber = mb.monto_dop ELSE l.debe = mb.monto_dop END) DESC,
                  l.id ASC
         LIMIT 1
       ) contra ON true
  LEFT JOIN LATERAL (
        SELECT COALESCE(SUM(l.debe) FILTER (WHERE l.descripcion LIKE 'Comisión bancaria%'), 0) AS comision_dop,
               COALESCE(SUM(l.debe) FILTER (
                 WHERE l.cuenta_id <> cb.cuenta_contable_id
                   AND (contra.linea_id IS NULL OR l.id <> contra.linea_id)
                   AND l.descripcion NOT LIKE 'Comisión bancaria%'
               ), 0) AS impuesto_dop
          FROM contabilidad.asiento_linea l
         WHERE l.asiento_id = asnt.id
       ) cargos ON true
      WHERE mb.cuenta_id = $1::uuid
        AND mb.origen_tabla = 'movimiento_bancario'
        AND mb.origen_id = mb.id
        AND mb.tipo IN ('deposito', 'transferencia_enviada')
        AND mb.estado = 'vigente'
      ORDER BY mb.fecha DESC, mb.creado_en DESC
      LIMIT 200`,
    [cuentaBancoId],
  );

  return filas.map((f) => {
    const tasa = f.tasa ? Number(f.tasa) : null;
    const aMoneda = (dop: number) =>
      tasa && tasa > 0 ? redondear(dop / tasa) : redondear(dop);

    return {
      id: f.id,
      numero: numeroDocumento("MB", f.numero),
      tipo: f.tipo_mov === "deposito" ? "ingreso" : "egreso",
      bancoNombre: f.banco_nombre,
      moneda: f.moneda,
      fechaIso: f.fecha,
      tipoCuentaCodigo: f.contra_codigo ?? "",
      tipoCuentaNombre: f.contra_nombre ?? "",
      monto: Number(f.monto),
      comision: aMoneda(Number(f.comision_dop)),
      impuesto: aMoneda(Number(f.impuesto_dop)),
      referencia: f.referencia,
      concepto: f.concepto,
      realizadoPor: f.realizado_por ?? "—",
    };
  });
}
