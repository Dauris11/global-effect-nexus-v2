import { consultar, consultarUna } from "@/lib/db";
import type { BloqueDelDia, BloqueHorario, PeriodoSinClases } from "@/lib/habitudes-horario";

/**
 * Lecturas del horario de clases de Habitudes. Sin `"use server"` ni nada de Next: la prueba
 * `scripts/probar-habitudes-horario-bd.ts` las llama directo contra la base.
 *
 * «Hoy», el día de la semana y la hora salen de SQL en hora de La Vega: el servidor corre en
 * UTC y a las 8 de la noche en La Vega ya sería el día siguiente.
 */

const HOY_RD = `(now() AT TIME ZONE 'America/Santo_Domingo')`;

/** Fecha (`YYYY-MM-DD`), día ISO y hora (`HH:MM`) de ahora mismo en La Vega. */
export async function momentoRD(): Promise<{ fecha: string; dia: number; hora: string }> {
  const fila = await consultarUna<{ fecha: string; dia: number; hora: string }>(
    `SELECT to_char(n, 'YYYY-MM-DD') AS fecha, EXTRACT(ISODOW FROM n)::int AS dia, to_char(n, 'HH24:MI') AS hora
       FROM (SELECT ${HOY_RD} AS n) x`,
  );

  return fila!;
}

const COLUMNAS_BLOQUE = `
  h.id, h.profesor_id, h.liceo_id, l.nombre AS liceo_nombre, h.dia_semana::int AS dia_semana,
  to_char(h.hora_inicio, 'HH24:MI') AS hora_inicio, to_char(h.hora_fin, 'HH24:MI') AS hora_fin`;

/** Bloques activos del horario de un profesor, o de todos si `profesorId` es `null`. */
export async function horarioDe(profesorId: string | null): Promise<(BloqueHorario & { profesor_nombre: string })[]> {
  return consultar(
    `SELECT ${COLUMNAS_BLOQUE}, u.nombre AS profesor_nombre
       FROM public.habitudes_horario h
       JOIN public.habitudes_liceo l ON l.id = h.liceo_id AND l.activo
       JOIN public.usuario u ON u.id = h.profesor_id
      WHERE h.activo AND ($1::uuid IS NULL OR h.profesor_id = $1)
      ORDER BY u.nombre, h.dia_semana, h.hora_inicio`,
    [profesorId],
  );
}

/**
 * Períodos sin clases que afectan a un profesor (los suyos y los de todos), o todos los
 * períodos si `profesorId` es `null`. Los ya pasados no se listan: no cambian nada.
 */
export async function periodosSinClases(profesorId: string | null): Promise<(PeriodoSinClases & { profesor_nombre: string | null })[]> {
  return consultar(
    `SELECT p.id, p.profesor_id, to_char(p.desde, 'YYYY-MM-DD') AS desde, to_char(p.hasta, 'YYYY-MM-DD') AS hasta,
            p.motivo, u.nombre AS profesor_nombre
       FROM public.habitudes_periodo_sin_clases p
       LEFT JOIN public.usuario u ON u.id = p.profesor_id
      WHERE p.hasta >= ${HOY_RD}::date
        AND ($1::uuid IS NULL OR p.profesor_id IS NULL OR p.profesor_id = $1)
      ORDER BY p.desde`,
    [profesorId],
  );
}

/**
 * Bloques de un día con su marca y si un período sin clases los cubre. Sin `fecha` es hoy en
 * La Vega; la prueba pasa un lunes fijo para no depender del reloj.
 */
export async function bloquesDelDia({
  fecha = null,
  profesorId = null,
}: { fecha?: string | null; profesorId?: string | null } = {}): Promise<BloqueDelDia[]> {
  return consultar(
    `WITH m AS (SELECT coalesce($1::date, ${HOY_RD}::date) AS fecha)
     SELECT ${COLUMNAS_BLOQUE},
            u.nombre AS profesor_nombre,
            (p.id IS NOT NULL) AS sin_clases,
            p.motivo AS motivo_sin_clases,
            v.id AS evidencia_id,
            v.en_liceo,
            v.distancia_m,
            v.latitud::float8 AS latitud, v.longitud::float8 AS longitud,
            l.latitud::float8 AS liceo_latitud, l.longitud::float8 AS liceo_longitud,
            to_char(v.hora_registro AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora_marca,
            coalesce(cardinality(v.fotos_urls), 0)::int AS fotos
       FROM m
       JOIN public.habitudes_horario h ON h.activo AND h.dia_semana = EXTRACT(ISODOW FROM m.fecha)
       JOIN public.usuario u ON u.id = h.profesor_id AND u.activo
       JOIN public.habitudes_liceo l ON l.id = h.liceo_id AND l.activo
       LEFT JOIN LATERAL (
         -- El período propio del profesor manda sobre el general: su motivo es el que se muestra.
         SELECT ps.id, ps.motivo
           FROM public.habitudes_periodo_sin_clases ps
          WHERE m.fecha BETWEEN ps.desde AND ps.hasta
            AND (ps.profesor_id IS NULL OR ps.profesor_id = h.profesor_id)
          ORDER BY ps.profesor_id NULLS LAST
          LIMIT 1
       ) p ON true
       LEFT JOIN public.habitudes_visita_evidencia v ON v.horario_id = h.id AND v.fecha_visita = m.fecha
      WHERE ($2::uuid IS NULL OR h.profesor_id = $2)
      ORDER BY u.nombre, h.hora_inicio`,
    [fecha, profesorId],
  );
}

/** Liceos activos a los que la dirección asignó al profesor: solo en esos puede poner clases. */
export async function liceosAsignadosA(profesorId: string): Promise<{ id: string; nombre: string; latitud: number | null; longitud: number | null }[]> {
  return consultar(
    `SELECT DISTINCT l.id, l.nombre, l.latitud::float8 AS latitud, l.longitud::float8 AS longitud
       FROM public.habitudes_liceo_profesor lp
       JOIN public.habitudes_liceo l ON l.id = lp.liceo_id AND l.activo
      WHERE lp.profesor_id = $1 AND lp.activo
      ORDER BY l.nombre`,
    [profesorId],
  );
}
