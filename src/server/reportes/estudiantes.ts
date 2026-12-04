import { consultar, consultarUna } from "@/lib/db";
import { estudiantesEnRiesgo } from "@/server/academico/riesgo";
import { contarExpedientes } from "@/server/expedientes/consultas";

/**
 * Cifras de becados que comparten el resumen ejecutivo y Reportes › Estudiantes (ronda 4: una sola fuente; antes
 * cada pantalla tenía su copia del SQL y podían no cuadrar).
 */
export type RepartoBecados = { nombre: string; valor: number };

/** Becados activos por universidad (siglas si las hay). `''` = sin universidad: la pantalla lo traduce. */
export function becadosPorUniversidad(): Promise<RepartoBecados[]> {
  return consultar<RepartoBecados>(
    `SELECT coalesce(u.siglas, nullif(e.universidad, ''), '') AS nombre, count(*)::int AS valor
       FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id
      WHERE e.tipo = 'becado' AND e.estado = 'activo'
      GROUP BY 1 ORDER BY valor DESC, nombre`,
  );
}

/** Becados activos por carrera. `''` = sin carrera. */
export function becadosPorCarrera(): Promise<RepartoBecados[]> {
  return consultar<RepartoBecados>(
    `SELECT coalesce(c.nombre, nullif(e.programa, ''), '') AS nombre, count(*)::int AS valor
       FROM estudiante e LEFT JOIN carrera c ON c.id = e.carrera_id
      WHERE e.tipo = 'becado' AND e.estado = 'activo'
      GROUP BY 1 ORDER BY valor DESC, nombre`,
  );
}

export type CifrasBecados = { activos: number; sinPatrocinador: number; enRiesgo: number; enPrueba: number };

/**
 * Dos conceptos DISTINTOS, con nombre distinto (ronda 4):
 * - «Becados en riesgo» (`enRiesgo`): la regla amplia de `estudiantesEnRiesgo` (acumulado o último período bajo
 *   el mínimo de su universidad, o materias reprobadas sin repetir). Es la del resumen y la del Inicio.
 * - «En prueba académica» (`enPrueba`): el filtro de Expedientes, índice ACUMULADO bajo el mínimo, de cualquier
 *   activo. Sale de `contarExpedientes` para que la cifra sea la misma que el chip de esa lista.
 * `sinPatrocinador`: becados que hoy beca la Fundación sola, lo normal (el patrocinador es opcional).
 */
export async function cifrasDeBecados(): Promise<CifrasBecados> {
  const [f, riesgo, enPrueba] = await Promise.all([
    consultarUna<{ activos: number; sinPatrocinador: number }>(
      `SELECT count(*) FILTER (WHERE e.estado = 'activo')::int AS activos,
              count(*) FILTER (WHERE e.estado = 'activo' AND e.patrocinador_id IS NULL
                                 AND NOT EXISTS (SELECT 1 FROM asignacion_beca a
                                                  WHERE a.estudiante_id = e.id AND a.estado = 'activo'))::int AS "sinPatrocinador"
         FROM estudiante e
        WHERE e.tipo = 'becado'`,
    ),
    estudiantesEnRiesgo(),
    contarExpedientes({ situacion: "en_riesgo" }),
  ]);

  return { activos: f?.activos ?? 0, sinPatrocinador: f?.sinPatrocinador ?? 0, enRiesgo: riesgo.length, enPrueba };
}
