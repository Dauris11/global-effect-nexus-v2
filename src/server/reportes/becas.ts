import { consultar } from "@/lib/db";
import type { Periodo } from "@/lib/periodo-reporte";
import { sqlEstadoEnFecha } from "@/server/expedientes/estado-en-fecha";

/**
 * Movimientos de la beca en un período: quién entró, quién fue suspendido, quién se graduó y
 * quién salió.
 *
 * - **Ingresos** salen de `estudiante.fecha_ingreso`, la fecha que la ficha enseña como
 *   «Ingresó el…»: existe también para los becados que se cargaron ya activos, sin historial.
 * - **Suspensiones, graduaciones y salidas** salen de `estudiante_etapa` (migración 0090), por
 *   su `fecha_efectiva`. Lo anterior a ese historial no tiene fecha: la pantalla lo avisa.
 */

export type Movimiento = {
  estudiante_id: string;
  nombre: string;
  tipo: "ingreso" | "suspendido" | "graduado" | "salida" | "reactivado";
  fecha: string;
  motivo: string | null;
};

export async function movimientosDeBeca(p: Periodo): Promise<Movimiento[]> {
  return consultar<Movimiento>(
    `SELECT e.id AS estudiante_id, e.nombre, 'ingreso' AS tipo, to_char(e.fecha_ingreso, 'YYYY-MM-DD') AS fecha, NULL AS motivo
       FROM estudiante e
      WHERE e.fecha_ingreso >= $1::date AND e.fecha_ingreso < $2::date
     UNION ALL
     SELECT e.id, e.nombre,
            CASE et.estado_nuevo::text
              WHEN 'suspendido' THEN 'suspendido'
              WHEN 'graduado' THEN 'graduado'
              WHEN 'activo' THEN 'reactivado'
              ELSE 'salida'
            END,
            to_char(f.dia, 'YYYY-MM-DD'), et.motivo
       FROM estudiante_etapa et
       JOIN estudiante e ON e.id = et.estudiante_id
       CROSS JOIN LATERAL (SELECT coalesce(et.fecha_efectiva, (et.creado_en AT TIME ZONE 'America/Santo_Domingo')::date) AS dia) f
      WHERE f.dia >= $1::date AND f.dia < $2::date
        AND (et.estado_nuevo::text IN ('suspendido', 'graduado', 'inactivo', 'retirado')
             -- Volver a activo desde una suspensión es reactivar, no ingresar de nuevo.
             OR (et.estado_nuevo::text = 'activo' AND et.estado_anterior::text IN ('suspendido', 'inactivo')))
      ORDER BY fecha DESC, nombre`,
    [p.desde, p.hasta],
  );
}

/** Cuántos hay HOY en cada estado: el contexto de los movimientos. */
export async function becadosPorEstado(): Promise<{ estado: string; total: number }[]> {
  return consultar(`SELECT estado::text AS estado, count(*)::int AS total FROM estudiante GROUP BY 1 ORDER BY 2 DESC`);
}

export type FilaEstudiante = {
  id: string;
  nombre: string;
  estado: string;
  materias: number;
  clases360: number;
  sesiones360: number;
  asistencias360: number;
  mesesServicio: number;
  mesesConServicio: number;
  reuniones: number;
};

/**
 * Por estudiante, en el período: materias de la universidad de los períodos que lo tocan,
 * clases de Global Effect 360 (y su asistencia en las sesiones del período) y el servicio
 * mensual de los meses que lo tocan (los de la Academia no piden servicio y no cuentan como falta). Solo becados con algo que contar o activos.
 */
export async function clasesYServiciosPorEstudiante(p: Periodo): Promise<FilaEstudiante[]> {
  return consultar<FilaEstudiante>(
    `WITH meses AS (
       SELECT to_char(m, 'YYYY-MM') AS mes
         FROM generate_series(date_trunc('month', $1::date), $2::date - 1, interval '1 month') m
     ),
     materias AS (
       SELECT i.estudiante_id, count(*) AS n
         FROM inscripcion i JOIN periodo pe ON pe.id = i.periodo_id
        WHERE pe.fecha_inicio < $2::date AND pe.fecha_fin >= $1::date
        GROUP BY 1
     ),
     clases AS (
       SELECT i.estudiante_id, count(DISTINCT i.id) AS n
         FROM inscripcion_360 i JOIN periodo pe ON pe.id = i.periodo_id
        WHERE pe.fecha_inicio < $2::date AND pe.fecha_fin >= $1::date AND i.estado <> 'retirada'
        GROUP BY 1
     ),
     asistencia AS (
       SELECT i.estudiante_id, count(*) AS sesiones, count(*) FILTER (WHERE a.presente) AS presentes
         FROM asistencia_360 a
         JOIN sesion_360 s ON s.id = a.sesion_id
         JOIN inscripcion_360 i ON i.id = a.inscripcion_id
        WHERE s.fecha >= $1::date AND s.fecha < $2::date
        GROUP BY 1
     ),
     servicio AS (
       SELECT r.estudiante_id, count(*) FILTER (WHERE r.hizo_servicio OR (NOT r.servicio_excusado
                AND ${sqlEstadoEnFecha("r.estudiante_id", "(to_date(r.mes, 'YYYY-MM') + interval '1 month - 1 day')::date")} <> 'academia_liderazgo')) AS meses, count(*) FILTER (WHERE r.hizo_servicio) AS con_servicio,
              count(*) FILTER (WHERE r.asistio_reunion) AS reuniones
         FROM cumplimiento_mensual r JOIN meses m ON m.mes = r.mes
        GROUP BY 1
     )
     SELECT e.id, e.nombre, e.estado::text AS estado,
            coalesce(ma.n, 0)::int AS materias, coalesce(c.n, 0)::int AS "clases360",
            coalesce(a.sesiones, 0)::int AS "sesiones360", coalesce(a.presentes, 0)::int AS "asistencias360",
            coalesce(s.meses, 0)::int AS "mesesServicio", coalesce(s.con_servicio, 0)::int AS "mesesConServicio",
            coalesce(s.reuniones, 0)::int AS reuniones
       FROM estudiante e
       LEFT JOIN materias ma ON ma.estudiante_id = e.id
       LEFT JOIN clases c ON c.estudiante_id = e.id
       LEFT JOIN asistencia a ON a.estudiante_id = e.id
       LEFT JOIN servicio s ON s.estudiante_id = e.id
      WHERE e.estado = 'activo' OR ma.n IS NOT NULL OR c.n IS NOT NULL OR a.sesiones IS NOT NULL OR s.meses IS NOT NULL
      ORDER BY e.nombre`,
    [p.desde, p.hasta],
  );
}
