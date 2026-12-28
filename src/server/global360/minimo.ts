import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { evaluarMinimo360, MINIMO_CLASES_360, type EvaluacionMinimo360 } from "@/lib/reglas-academicas";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

/**
 * El mínimo de clases de Global Effect 360 por cuatrimestre. 360 son clases de la Fundación, no de la universidad: las
 * materias de la carrera no cuentan aquí. Una sola cuenta para el portal, Administración, Inicio, los avisos y Elly.
 *
 * `e` y `periodo` son columnas o parámetros de la consulta, nunca valores.
 */
const tomadas = (e: string, periodo: string) =>
  `(SELECT count(*)::int FROM inscripcion_360 t WHERE t.estudiante_id = ${e} AND t.periodo_id = ${periodo} AND t.estado <> 'retirada')`;

/** Las que aún puede elegir: del catálogo activo, ni aprobadas antes ni tomadas en ese período. */
const elegibles = (e: string, periodo: string) =>
  `(SELECT count(*)::int FROM materia_360 m WHERE m.activa AND NOT EXISTS (
     SELECT 1 FROM inscripcion_360 x WHERE x.materia_id = m.id AND x.estudiante_id = ${e}
        AND (x.estado = 'aprobada' OR (x.periodo_id = ${periodo} AND x.estado <> 'retirada'))))`;

/** Ya tiene clase en esa tanda del período. La de la otra tanda no cuenta: cada una se elige aparte. */
export const sqlEligioTanda = (e: string, periodo: string, ronda: string) =>
  `EXISTS (SELECT 1 FROM inscripcion_360 t WHERE t.estudiante_id = ${e} AND t.periodo_id = ${periodo} AND t.ronda = ${ronda} AND t.estado <> 'retirada')`;

/** Le falta elegir y tiene qué elegir: a quien ya aprobó todo el programa no se le recuerda nada. */
export const sqlFaltaElegirTanda = (e: string, periodo: string, ronda: string) =>
  `(NOT ${sqlEligioTanda(e, periodo, ronda)} AND ${elegibles(e, periodo)} > 0)`;

type Periodo = { id: string; nombre: string };

/** El cuatrimestre del que se habla: el de la ventana de prematrícula abierta o anunciada; si no hay, el de hoy. */
export async function periodoDelMinimo(): Promise<Periodo | null> {
  return consultarUna<Periodo>(
    `SELECT p.id, p.nombre
       FROM periodo p
       LEFT JOIN ventana_prematricula v ON v.periodo_id = p.id AND v.activa AND now() < v.cierra
      WHERE v.id IS NOT NULL OR (${SQL_HOY_RD} BETWEEN p.fecha_inicio AND p.fecha_fin)
      ORDER BY (v.id IS NOT NULL AND now() >= v.abre) DESC, (v.id IS NOT NULL) DESC, p.fecha_inicio DESC
      LIMIT 1`,
  );
}

export type Cumplimiento360 = EvaluacionMinimo360 & { periodoNombre: string | null };

export async function cumplimiento360(estudianteId: string | null, esUniversitario: boolean, periodoId?: string | null): Promise<Cumplimiento360> {
  const periodo = periodoId ? await consultarUna<Periodo>(`SELECT id, nombre FROM periodo WHERE id = $1`, [periodoId]) : await periodoDelMinimo();
  const n =
    periodo && estudianteId
      ? await consultarUna<{ tomadas: number; elegibles: number }>(
          `SELECT ${tomadas("$1::uuid", "$2::uuid")} AS tomadas, ${elegibles("$1::uuid", "$2::uuid")} AS elegibles`,
          [estudianteId, periodo.id],
        )
      : null;

  return { periodoNombre: periodo?.nombre ?? null, ...evaluarMinimo360({ esUniversitario, tomadas: n?.tomadas ?? 0, elegibles: n?.elegibles ?? 0 }) };
}

export type BajoMinimo360 = { id: string; nombre: string; tomadas: number; minimo: number };

/** Becados activos y universitarios que no llegan al mínimo del período. Los externos de 360 no son becados: no se les exige. */
export async function becadosBajoMinimo360(periodoId: string): Promise<BajoMinimo360[]> {
  return consultar<BajoMinimo360>(
    `SELECT x.id, x.nombre, x.tomadas, least($2::int, x.tomadas + x.elegibles)::int AS minimo
       FROM (SELECT e.id, ${nombreDistinguible("e")} AS nombre, ${tomadas("e.id", "$1::uuid")} AS tomadas, ${elegibles("e.id", "$1::uuid")} AS elegibles
               FROM estudiante e
              WHERE e.tipo = 'becado' AND e.estado = 'activo' AND btrim(coalesce(e.universidad, '')) <> '') x
      WHERE x.tomadas < least($2::int, x.tomadas + x.elegibles)
      ORDER BY x.tomadas, x.nombre`,
    [periodoId, MINIMO_CLASES_360],
  );
}
