import { requerirPermiso } from "@/lib/auth";
import { redondear } from "@/lib/contabilidad/cajas";
import { esUuid } from "@/lib/contabilidad/formato";
import { type CategoriaPresupuesto, esCategoriaPresupuesto } from "@/lib/contabilidad/presupuesto";
import { consultar, consultarUna } from "@/lib/db";

export type { CategoriaPresupuesto };

export type CuentaAsignablePresupuesto = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: CategoriaPresupuesto;
};

export type CuentaVinculada = {
  id: string;
  codigo: string;
  nombre: string;
};

export type TipoPresupuestoConfig = {
  id: string;
  categoria: CategoriaPresupuesto;
  nombre: string;
  activo: boolean;
  orden: number;
  cuentas: CuentaVinculada[];
  enUso: boolean;
};

export type PresupuestoGeneralResumen = {
  id: string;
  titulo: string;
  anio: number;
  creadoPor: string;
  creadoEn: string;
  presupuestoGastoId: string | null;
  presupuestoIngresoId: string | null;
};

export type FilaAreaPresupuesto = {
  tipoId: string;
  area: string;
  cuentas: CuentaVinculada[];
  bloqueado: boolean;
  totalPresupuestado: number;
  totalEjecutado: number;
  /** `null` cuando totalPresupuestado = 0 para evitar división por cero. */
  porcentaje: number | null;
};

export type ResumenPresupuesto = {
  general: PresupuestoGeneralResumen;
  presupuestoId: string;
  categoria: CategoriaPresupuesto;
  areas: FilaAreaPresupuesto[];
  totalPresupuestado: number;
  totalEjecutado: number;
  porcentajeTotal: number | null;
};

/** Una cuenta que originó parte del ejecutado de un mes (solo las de saldo distinto de cero). */
export type CuentaEjecutadaMes = {
  cuentaId: string;
  nombre: string;
  monto: number;
};

export type FilaMesPresupuesto = {
  mes: number;
  presupuestado: number;
  ejecutado: number;
  resultado: number;
  cuentas: CuentaEjecutadaMes[];
};

export type DetalleMensualArea = {
  general: PresupuestoGeneralResumen;
  presupuestoId: string;
  categoria: CategoriaPresupuesto;
  tipo: TipoPresupuestoConfig;
  bloqueado: boolean;
  guardadoEn: string | null;
  guardadoPor: string | null;
  meses: FilaMesPresupuesto[];
  totalPresupuestado: number;
  totalEjecutado: number;
  totalResultado: number;
};

/**
 * Lo ejecutado se mide en la naturaleza de la cuenta: un gasto (deudora) crece por
 * el debe y un ingreso (acreedora) por el haber. Con el mismo signo para ambos, el
 * ingreso cobrado saldría negativo.
 */
function sqlEjecutado(categoria: CategoriaPresupuesto): string {
  return categoria === "ingreso" ? "(al.haber - al.debe)" : "(al.debe - al.haber)";
}

/**
 * Cuentas auxiliares activas de gasto e ingreso disponibles para asignar
 * a tipos de presupuesto en Configuración Contable > Presupuesto.
 */
export async function cuentasParaPresupuesto(): Promise<CuentaAsignablePresupuesto[]> {
  await requerirPermiso("contabilidad.leer");
  return consultar<CuentaAsignablePresupuesto>(
    `SELECT id, codigo, nombre, tipo
       FROM contabilidad.cuenta_contable
      WHERE activa = true
        AND admite_movimiento = true
        AND tipo IN ('gasto', 'ingreso')
      ORDER BY contabilidad.clave_codigo(codigo)`,
  );
}

/**
 * Lista los tipos/áreas de presupuesto configurados en contabilidad junto con
 * sus cuentas contables asignadas y si ya tienen capturas en algún presupuesto.
 */
export async function listarTiposPresupuestoConfig(
  categoria?: CategoriaPresupuesto,
): Promise<TipoPresupuestoConfig[]> {
  await requerirPermiso("contabilidad.leer");

  const filas = await consultar<{
    id: string;
    categoria: CategoriaPresupuesto;
    nombre: string;
    activo: boolean;
    orden: number;
    cuentas: CuentaVinculada[] | null;
    en_uso: boolean;
  }>(
    `SELECT t.id,
            t.categoria,
            t.nombre,
            t.activo,
            t.orden::int AS orden,
            COALESCE((
              SELECT json_agg(
                       json_build_object(
                         'id', cc.id,
                         'codigo', cc.codigo,
                         'nombre', cc.nombre
                       ) ORDER BY contabilidad.clave_codigo(cc.codigo)
                     )
                FROM contabilidad.presupuesto_tipo_cuenta ptc
                JOIN contabilidad.cuenta_contable cc ON cc.id = ptc.cuenta_id
               WHERE ptc.tipo_id = t.id
            ), '[]'::json) AS cuentas,
            (
              EXISTS (SELECT 1 FROM contabilidad.presupuesto_mensual pm WHERE pm.tipo_id = t.id)
              OR EXISTS (SELECT 1 FROM contabilidad.presupuesto_area_estado pae WHERE pae.tipo_id = t.id)
            ) AS en_uso
       FROM contabilidad.presupuesto_tipo t
      WHERE ($1::text IS NULL OR t.categoria = $1)
      ORDER BY t.activo DESC, t.orden ASC, lower(t.nombre) ASC`,
    [categoria ?? null],
  );

  return filas.map((f) => ({
    id: f.id,
    categoria: f.categoria,
    nombre: f.nombre,
    activo: f.activo,
    orden: f.orden,
    cuentas: Array.isArray(f.cuentas) ? f.cuentas : [],
    enUso: Boolean(f.en_uso),
  }));
}

/** Lista todos los Presupuestos Generales (jerarquía superior: Título + Año). */
export async function listarPresupuestosGenerales(): Promise<PresupuestoGeneralResumen[]> {
  await requerirPermiso("contabilidad.leer");

  return consultar<PresupuestoGeneralResumen>(
    `SELECT g.id,
            g.titulo,
            g.anio::int AS anio,
            u.nombre AS "creadoPor",
            to_char(g.creado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS "creadoEn",
            (SELECT p.id FROM contabilidad.presupuesto p
              WHERE p.presupuesto_general_id = g.id AND p.tipo = 'gasto' LIMIT 1)
              AS "presupuestoGastoId",
            (SELECT p.id FROM contabilidad.presupuesto p
              WHERE p.presupuesto_general_id = g.id AND p.tipo = 'ingreso' LIMIT 1)
              AS "presupuestoIngresoId"
       FROM contabilidad.presupuesto_general g
       JOIN public.usuario u ON u.id = g.creado_por
      ORDER BY g.anio DESC, g.creado_en DESC`,
  );
}

/** Obtiene un Presupuesto General puntual por su UUID. */
export async function obtenerPresupuestoGeneral(
  generalId: string,
): Promise<PresupuestoGeneralResumen | null> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId)) return null;

  return consultarUna<PresupuestoGeneralResumen>(
    `SELECT g.id,
            g.titulo,
            g.anio::int AS anio,
            u.nombre AS "creadoPor",
            to_char(g.creado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS "creadoEn",
            (SELECT p.id FROM contabilidad.presupuesto p
              WHERE p.presupuesto_general_id = g.id AND p.tipo = 'gasto' LIMIT 1)
              AS "presupuestoGastoId",
            (SELECT p.id FROM contabilidad.presupuesto p
              WHERE p.presupuesto_general_id = g.id AND p.tipo = 'ingreso' LIMIT 1)
              AS "presupuestoIngresoId"
       FROM contabilidad.presupuesto_general g
       JOIN public.usuario u ON u.id = g.creado_por
      WHERE g.id = $1`,
    [generalId],
  );
}

/**
 * Vista por áreas de un presupuesto de gasto o de ingreso: carga los tipos
 * configurados para esa categoría, suma lo presupuestado y calcula el ejecutado
 * desde los asientos vigentes del año del Presupuesto General.
 */
export async function obtenerResumenPresupuesto(
  generalId: string,
  categoria: CategoriaPresupuesto,
): Promise<ResumenPresupuesto | null> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId) || !esCategoriaPresupuesto(categoria)) return null;

  const general = await obtenerPresupuestoGeneral(generalId);
  if (!general) return null;
  const presupuestoId =
    categoria === "gasto" ? general.presupuestoGastoId : general.presupuestoIngresoId;
  if (!presupuestoId) return null;

  const [tipos, totalesPres, totalesEjec, ejecutadoUnico] = await Promise.all([
    consultar<{
      id: string;
      nombre: string;
      cuentas: CuentaVinculada[] | null;
      bloqueado: boolean;
    }>(
      `SELECT t.id,
              t.nombre,
              COALESCE((
                SELECT json_agg(
                         json_build_object(
                           'id', cc.id,
                           'codigo', cc.codigo,
                           'nombre', cc.nombre
                         ) ORDER BY contabilidad.clave_codigo(cc.codigo)
                       )
                  FROM contabilidad.presupuesto_tipo_cuenta ptc
                  JOIN contabilidad.cuenta_contable cc ON cc.id = ptc.cuenta_id
                 WHERE ptc.tipo_id = t.id
              ), '[]'::json) AS cuentas,
              COALESCE(ae.bloqueado, false) AS bloqueado
         FROM contabilidad.presupuesto_tipo t
         LEFT JOIN contabilidad.presupuesto_area_estado ae
                ON ae.presupuesto_id = $1 AND ae.tipo_id = t.id
        WHERE t.categoria = $2
          AND (
            t.activo = true
            OR EXISTS (
              SELECT 1 FROM contabilidad.presupuesto_mensual pm
               WHERE pm.presupuesto_id = $1 AND pm.tipo_id = t.id
            )
          )
        ORDER BY t.orden ASC, lower(t.nombre) ASC`,
      [presupuestoId, categoria],
    ),
    consultar<{ tipo_id: string; total: number }>(
      `SELECT tipo_id, COALESCE(SUM(presupuestado), 0)::float8 AS total
         FROM contabilidad.presupuesto_mensual
        WHERE presupuesto_id = $1
        GROUP BY tipo_id`,
      [presupuestoId],
    ),
    consultar<{ tipo_id: string; total: number }>(
      `SELECT ptc.tipo_id,
              COALESCE(SUM(${sqlEjecutado(categoria)}), 0)::float8 AS total
         FROM contabilidad.presupuesto_tipo_cuenta ptc
         JOIN contabilidad.presupuesto_tipo pt ON pt.id = ptc.tipo_id AND pt.categoria = $2
         JOIN contabilidad.asiento_linea al ON al.cuenta_id = ptc.cuenta_id
         JOIN contabilidad.asiento a ON a.id = al.asiento_id
        WHERE a.anulado = false
          AND EXTRACT(YEAR FROM a.fecha)::int = $1
        GROUP BY ptc.tipo_id`,
      [general.anio, categoria],
    ),
    // El total, cada cuenta UNA vez: una cuenta vinculada a dos áreas sale en las dos filas, pero sumar
    // las áreas la contaba doble (RD$10,000 más que «Gastos totales» del panel).
    consultarUna<{ total: number }>(
      `SELECT COALESCE(SUM(${sqlEjecutado(categoria)}), 0)::float8 AS total
         FROM contabilidad.asiento_linea al
         JOIN contabilidad.asiento a ON a.id = al.asiento_id
        WHERE a.anulado = false
          AND EXTRACT(YEAR FROM a.fecha)::int = $1
          AND al.cuenta_id IN (SELECT ptc.cuenta_id
                                 FROM contabilidad.presupuesto_tipo_cuenta ptc
                                 JOIN contabilidad.presupuesto_tipo pt ON pt.id = ptc.tipo_id AND pt.categoria = $2)`,
      [general.anio, categoria],
    ),
  ]);

  const presPorTipo = new Map(totalesPres.map((r) => [r.tipo_id, redondear(Number(r.total) || 0)]));
  const ejecPorTipo = new Map(totalesEjec.map((r) => [r.tipo_id, redondear(Number(r.total) || 0)]));

  const areas: FilaAreaPresupuesto[] = tipos.map((t) => {
    const totalPresupuestado = presPorTipo.get(t.id) ?? 0;
    const totalEjecutado = ejecPorTipo.get(t.id) ?? 0;
    const porcentaje =
      totalPresupuestado > 0
        ? redondear((totalEjecutado / totalPresupuestado) * 100)
        : null;
    return {
      tipoId: t.id,
      area: t.nombre,
      cuentas: Array.isArray(t.cuentas) ? t.cuentas : [],
      bloqueado: Boolean(t.bloqueado),
      totalPresupuestado,
      totalEjecutado,
      porcentaje,
    };
  });

  const totalPresupuestado = redondear(areas.reduce((acc, a) => acc + a.totalPresupuestado, 0));
  const totalEjecutado = redondear(Number(ejecutadoUnico?.total ?? 0));
  const porcentajeTotal =
    totalPresupuestado > 0 ? redondear((totalEjecutado / totalPresupuestado) * 100) : null;

  return {
    general,
    presupuestoId,
    categoria,
    areas,
    totalPresupuestado,
    totalEjecutado,
    porcentajeTotal,
  };
}

/**
 * Vista detallada mensual (12 meses: Enero a Diciembre) de un área/tipo de presupuesto.
 *
 * - `presupuestado` proviene de `contabilidad.presupuesto_mensual`.
 * - `ejecutado` se agrupa dinámicamente por mes (1..12) y año del Presupuesto General
 *   desde `contabilidad.asiento` + `contabilidad.asiento_linea` de las cuentas asignadas.
 * - `resultado = presupuestado - ejecutado`.
 */
export async function obtenerDetalleMensualArea(
  generalId: string,
  tipoId: string,
  categoria: CategoriaPresupuesto = "gasto",
): Promise<DetalleMensualArea | null> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId) || !esUuid(tipoId) || !esCategoriaPresupuesto(categoria)) return null;

  const general = await obtenerPresupuestoGeneral(generalId);
  if (!general) return null;

  const presupuestoId =
    categoria === "gasto" ? general.presupuestoGastoId : general.presupuestoIngresoId;
  if (!presupuestoId) return null;

  const [tipoFila, estadoArea, mensualesPres, mensualesEjec] = await Promise.all([
    consultarUna<{
      id: string;
      categoria: CategoriaPresupuesto;
      nombre: string;
      activo: boolean;
      orden: number;
      cuentas: CuentaVinculada[] | null;
    }>(
      `SELECT t.id,
              t.categoria,
              t.nombre,
              t.activo,
              t.orden::int AS orden,
              COALESCE((
                SELECT json_agg(
                         json_build_object(
                           'id', cc.id,
                           'codigo', cc.codigo,
                           'nombre', cc.nombre
                         ) ORDER BY contabilidad.clave_codigo(cc.codigo)
                       )
                  FROM contabilidad.presupuesto_tipo_cuenta ptc
                  JOIN contabilidad.cuenta_contable cc ON cc.id = ptc.cuenta_id
                 WHERE ptc.tipo_id = t.id
              ), '[]'::json) AS cuentas
         FROM contabilidad.presupuesto_tipo t
        WHERE t.id = $1 AND t.categoria = $2`,
      [tipoId, categoria],
    ),
    consultarUna<{
      bloqueado: boolean;
      guardado_en: string | null;
      guardado_por: string | null;
    }>(
      `SELECT ae.bloqueado,
              to_char(ae.guardado_en AT TIME ZONE 'America/Santo_Domingo', 'DD/MM/YYYY HH24:MI') AS guardado_en,
              u.nombre AS guardado_por
         FROM contabilidad.presupuesto_area_estado ae
         LEFT JOIN public.usuario u ON u.id = ae.guardado_por
        WHERE ae.presupuesto_id = $1 AND ae.tipo_id = $2`,
      [presupuestoId, tipoId],
    ),
    consultar<{ mes: number; presupuestado: number }>(
      `SELECT mes::int AS mes, presupuestado::float8 AS presupuestado
         FROM contabilidad.presupuesto_mensual
        WHERE presupuesto_id = $1 AND tipo_id = $2
        ORDER BY mes ASC`,
      [presupuestoId, tipoId],
    ),
    // Por cuenta y mes: el total del mes se arma sumando estas filas, así el
    // desglose que se despliega siempre cuadra con el ejecutado de la fila.
    // `<> 0` y no `> 0`: una reversión neta también explica el ejecutado.
    consultar<{ mes: number; cuenta_id: string; nombre: string; ejecutado: number }>(
      `SELECT EXTRACT(MONTH FROM a.fecha)::int AS mes,
              cc.id AS cuenta_id,
              cc.nombre,
              SUM(${sqlEjecutado(categoria)})::float8 AS ejecutado
         FROM contabilidad.asiento a
         JOIN contabilidad.asiento_linea al ON al.asiento_id = a.id
         JOIN contabilidad.presupuesto_tipo_cuenta ptc ON ptc.cuenta_id = al.cuenta_id
         JOIN contabilidad.cuenta_contable cc ON cc.id = al.cuenta_id
        WHERE ptc.tipo_id = $1
          AND a.anulado = false
          AND EXTRACT(YEAR FROM a.fecha)::int = $2
        GROUP BY EXTRACT(MONTH FROM a.fecha)::int, cc.id, cc.nombre
       HAVING SUM(${sqlEjecutado(categoria)}) <> 0
        ORDER BY mes ASC, lower(cc.nombre) ASC`,
      [tipoId, general.anio],
    ),
  ]);

  if (!tipoFila) return null;

  const presPorMes = new Map(mensualesPres.map((r) => [r.mes, redondear(Number(r.presupuestado) || 0)]));
  const cuentasPorMes = new Map<number, CuentaEjecutadaMes[]>();
  for (const r of mensualesEjec) {
    const monto = redondear(Number(r.ejecutado) || 0);
    if (monto === 0) continue;
    const lista = cuentasPorMes.get(r.mes) ?? [];
    lista.push({ cuentaId: r.cuenta_id, nombre: r.nombre, monto });
    cuentasPorMes.set(r.mes, lista);
  }

  const meses: FilaMesPresupuesto[] = Array.from({ length: 12 }, (_, idx) => {
    const mes = idx + 1;
    const presupuestado = presPorMes.get(mes) ?? 0;
    const cuentas = cuentasPorMes.get(mes) ?? [];
    const ejecutado = redondear(cuentas.reduce((acc, c) => acc + c.monto, 0));
    const resultado = redondear(presupuestado - ejecutado);
    return { mes, presupuestado, ejecutado, resultado, cuentas };
  });

  const totalPresupuestado = redondear(meses.reduce((acc, m) => acc + m.presupuestado, 0));
  const totalEjecutado = redondear(meses.reduce((acc, m) => acc + m.ejecutado, 0));
  const totalResultado = redondear(totalPresupuestado - totalEjecutado);

  return {
    general,
    presupuestoId,
    categoria,
    tipo: {
      id: tipoFila.id,
      categoria: tipoFila.categoria,
      nombre: tipoFila.nombre,
      activo: tipoFila.activo,
      orden: tipoFila.orden,
      cuentas: Array.isArray(tipoFila.cuentas) ? tipoFila.cuentas : [],
      enUso: Boolean(estadoArea?.bloqueado || mensualesPres.length > 0),
    },
    bloqueado: Boolean(estadoArea?.bloqueado),
    guardadoEn: estadoArea?.guardado_en ?? null,
    guardadoPor: estadoArea?.guardado_por ?? null,
    meses,
    totalPresupuestado,
    totalEjecutado,
    totalResultado,
  };
}
