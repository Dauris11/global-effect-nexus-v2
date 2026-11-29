import { requerirPermiso } from "@/lib/auth";
import { redondear } from "@/lib/contabilidad/cajas";
import { esUuid } from "@/lib/contabilidad/formato";
import { consultar, consultarUna } from "@/lib/db";

export type CategoriaPresupuesto = "gasto" | "ingreso";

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

export type ResumenPresupuestoGasto = {
  general: PresupuestoGeneralResumen;
  presupuestoId: string;
  areas: FilaAreaPresupuesto[];
  totalPresupuestado: number;
  totalEjecutado: number;
  porcentajeTotal: number | null;
};

export type FilaMesPresupuesto = {
  mes: number;
  presupuestado: number;
  ejecutado: number;
  resultado: number;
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
 * Vista general del Presupuesto de Gasto:
 * Carga automáticamente todos los tipos de presupuesto de gasto configurados
 * en contabilidad, suma el presupuesto mensual guardado y calcula dinámicamente
 * el total ejecutado desde los asientos vigentes del año correspondiente.
 */
export async function obtenerResumenPresupuestoGasto(
  generalId: string,
): Promise<ResumenPresupuestoGasto | null> {
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId)) return null;

  const general = await obtenerPresupuestoGeneral(generalId);
  if (!general || !general.presupuestoGastoId) return null;
  const presupuestoId = general.presupuestoGastoId;

  const [tipos, totalesPres, totalesEjec] = await Promise.all([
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
        WHERE t.categoria = 'gasto'
          AND (
            t.activo = true
            OR EXISTS (
              SELECT 1 FROM contabilidad.presupuesto_mensual pm
               WHERE pm.presupuesto_id = $1 AND pm.tipo_id = t.id
            )
          )
        ORDER BY t.orden ASC, lower(t.nombre) ASC`,
      [presupuestoId],
    ),
    consultar<{ tipo_id: string; total: number }>(
      `SELECT tipo_id, COALESCE(SUM(presupuestado), 0)::float8 AS total
         FROM contabilidad.presupuesto_mensual
        WHERE presupuesto_id = $1
        GROUP BY tipo_id`,
      [presupuestoId],
    ),
    // Ejecutado real de las cuentas de gasto vinculadas a cada tipo en el año del presupuesto general
    consultar<{ tipo_id: string; total: number }>(
      `SELECT ptc.tipo_id,
              COALESCE(SUM(al.debe - al.haber), 0)::float8 AS total
         FROM contabilidad.presupuesto_tipo_cuenta ptc
         JOIN contabilidad.presupuesto_tipo pt ON pt.id = ptc.tipo_id AND pt.categoria = 'gasto'
         JOIN contabilidad.asiento_linea al ON al.cuenta_id = ptc.cuenta_id
         JOIN contabilidad.asiento a ON a.id = al.asiento_id
        WHERE a.anulado = false
          AND EXTRACT(YEAR FROM a.fecha)::int = $1
        GROUP BY ptc.tipo_id`,
      [general.anio],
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
  const totalEjecutado = redondear(areas.reduce((acc, a) => acc + a.totalEjecutado, 0));
  const porcentajeTotal =
    totalPresupuestado > 0 ? redondear((totalEjecutado / totalPresupuestado) * 100) : null;

  return {
    general,
    presupuestoId,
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
  if (!esUuid(generalId) || !esUuid(tipoId)) return null;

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
    consultar<{ mes: number; ejecutado: number }>(
      `SELECT EXTRACT(MONTH FROM a.fecha)::int AS mes,
              COALESCE(SUM(
                CASE WHEN $3 = 'gasto' THEN (al.debe - al.haber) ELSE (al.haber - al.debe) END
              ), 0)::float8 AS ejecutado
         FROM contabilidad.asiento a
         JOIN contabilidad.asiento_linea al ON al.asiento_id = a.id
         JOIN contabilidad.presupuesto_tipo_cuenta ptc ON ptc.cuenta_id = al.cuenta_id
        WHERE ptc.tipo_id = $1
          AND a.anulado = false
          AND EXTRACT(YEAR FROM a.fecha)::int = $2
        GROUP BY EXTRACT(MONTH FROM a.fecha)::int`,
      [tipoId, general.anio, categoria],
    ),
  ]);

  if (!tipoFila) return null;

  const presPorMes = new Map(mensualesPres.map((r) => [r.mes, redondear(Number(r.presupuestado) || 0)]));
  const ejecPorMes = new Map(mensualesEjec.map((r) => [r.mes, redondear(Number(r.ejecutado) || 0)]));

  const meses: FilaMesPresupuesto[] = Array.from({ length: 12 }, (_, idx) => {
    const mes = idx + 1;
    const presupuestado = presPorMes.get(mes) ?? 0;
    const ejecutado = ejecPorMes.get(mes) ?? 0;
    const resultado = redondear(presupuestado - ejecutado);
    return { mes, presupuestado, ejecutado, resultado };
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
