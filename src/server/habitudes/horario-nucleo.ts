import { consultarUna } from "@/lib/db";
import { evaluarUbicacion, sePuedeMarcar, tandaDeHora } from "@/lib/habitudes-horario";
import { momentoRD } from "@/server/habitudes/horario";

/**
 * Escrituras del horario de Habitudes sin Next (sin sesión, sin caché): las acciones de
 * `horario-acciones.ts` validan permisos y luego llaman aquí, y la prueba contra la base
 * llama aquí directo. Devuelven un `codigo` y no un texto: la pantalla lo traduce.
 */

export type CodigoHorario =
  | "solapado"
  | "no_existe"
  | "ajeno"
  | "otro_dia"
  | "sin_clases"
  | "temprano"
  | "sin_fotos";

/**
 * Crea o edita un bloque. Rechaza que se solape con otro bloque del mismo profesor y día: el
 * profesor no puede estar en dos liceos a la vez, y un solape daría dos «sin marcar» por una
 * sola clase.
 */
export async function guardarBloqueEnBase(b: {
  id: string | null;
  profesorId: string;
  liceoId: string;
  dia: number;
  inicio: string;
  fin: string;
  creadoPor: string;
}): Promise<{ ok: true; id: string } | { ok: false; codigo: CodigoHorario }> {
  const choque = await consultarUna(
    `SELECT 1 FROM public.habitudes_horario
      WHERE profesor_id = $1 AND dia_semana = $2 AND activo
        AND id IS DISTINCT FROM $5::uuid
        AND hora_inicio < $4::time AND hora_fin > $3::time
      LIMIT 1`,
    [b.profesorId, b.dia, b.inicio, b.fin, b.id],
  );
  if (choque) return { ok: false, codigo: "solapado" };

  const fila = b.id
    ? await consultarUna<{ id: string }>(
        `UPDATE public.habitudes_horario
            SET liceo_id = $2, dia_semana = $3, hora_inicio = $4::time, hora_fin = $5::time
          WHERE id = $1 AND profesor_id = $6 AND activo
         RETURNING id`,
        [b.id, b.liceoId, b.dia, b.inicio, b.fin, b.profesorId],
      )
    : await consultarUna<{ id: string }>(
        `INSERT INTO public.habitudes_horario (profesor_id, liceo_id, dia_semana, hora_inicio, hora_fin, creado_por)
         VALUES ($1, $2, $3, $4::time, $5::time, $6)
         RETURNING id`,
        [b.profesorId, b.liceoId, b.dia, b.inicio, b.fin, b.creadoPor],
      );

  return fila ? { ok: true, id: fila.id } : { ok: false, codigo: "no_existe" };
}

/**
 * Marca una clase: guarda la evidencia ligada a su bloque y al día, con la distancia al liceo
 * calculada AQUÍ con las coordenadas del liceo de la base. El cliente solo manda su posición;
 * nunca decide si «está en el liceo» ni qué liceo es.
 *
 * Una segunda marca del mismo bloque el mismo día no crea otra fila: agrega las fotos y se
 * queda con la mejor ubicación (la más cercana), porque el profesor que sube más fotos al
 * terminar no debe perder la marca que hizo dentro del aula.
 *
 * `momento` solo lo pasa la prueba, para no depender del reloj.
 */
export async function registrarClaseEnBase(c: {
  profesorId: string;
  horarioId: string;
  posicion: { lat: number; lng: number } | null;
  fotos: string[];
  estudiantes: number;
  tema: string | null;
  observaciones: string | null;
  momento?: { fecha: string; hora: string };
}): Promise<
  | { ok: true; id: string; en_liceo: boolean | null; distancia_m: number | null }
  | { ok: false; codigo: CodigoHorario }
> {
  if (c.fotos.length === 0) return { ok: false, codigo: "sin_fotos" };
  const momento = c.momento ?? (await momentoRD());

  const bloque = await consultarUna<{
    profesor_id: string;
    liceo_id: string;
    hora_inicio: string;
    es_su_dia: boolean;
    sin_clases: boolean;
    latitud: number | null;
    longitud: number | null;
  }>(
    `SELECT h.profesor_id, h.liceo_id, to_char(h.hora_inicio, 'HH24:MI') AS hora_inicio,
            h.dia_semana = EXTRACT(ISODOW FROM $2::date) AS es_su_dia,
            EXISTS (
              SELECT 1 FROM public.habitudes_periodo_sin_clases ps
               WHERE $2::date BETWEEN ps.desde AND ps.hasta
                 AND (ps.profesor_id IS NULL OR ps.profesor_id = h.profesor_id)
            ) AS sin_clases,
            l.latitud::float8 AS latitud, l.longitud::float8 AS longitud
       FROM public.habitudes_horario h
       JOIN public.habitudes_liceo l ON l.id = h.liceo_id AND l.activo
      WHERE h.id = $1 AND h.activo`,
    [c.horarioId, momento.fecha],
  );

  if (!bloque) return { ok: false, codigo: "no_existe" };
  if (bloque.profesor_id !== c.profesorId) return { ok: false, codigo: "ajeno" };
  if (!bloque.es_su_dia) return { ok: false, codigo: "otro_dia" };
  if (bloque.sin_clases) return { ok: false, codigo: "sin_clases" };
  if (!sePuedeMarcar({ sin_clases: false, hora_inicio: bloque.hora_inicio }, momento.hora)) {
    return { ok: false, codigo: "temprano" };
  }

  const { distancia_m, en_liceo } = evaluarUbicacion({ lat: bloque.latitud, lng: bloque.longitud }, c.posicion);

  const fila = await consultarUna<{ id: string; en_liceo: boolean | null; distancia_m: number | null }>(
    `INSERT INTO public.habitudes_visita_evidencia AS v (
       liceo_id, facilitador_id, fecha_visita, tema_impartido, tanda, estudiantes_impactados, observaciones,
       fotos_urls, estado, latitud, longitud, horario_id, hora_registro, distancia_m, en_liceo
     ) VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, 'completada', $9, $10, $11, now(), $12, $13)
     ON CONFLICT (horario_id, fecha_visita) WHERE horario_id IS NOT NULL
     DO UPDATE SET
       fotos_urls = v.fotos_urls || EXCLUDED.fotos_urls,
       estudiantes_impactados = GREATEST(v.estudiantes_impactados, EXCLUDED.estudiantes_impactados),
       observaciones = coalesce(EXCLUDED.observaciones, v.observaciones),
       -- Se conserva la marca más cercana: sus coordenadas, su distancia y su «en el liceo».
       latitud = CASE WHEN EXCLUDED.distancia_m < v.distancia_m OR v.distancia_m IS NULL THEN coalesce(EXCLUDED.latitud, v.latitud) ELSE v.latitud END,
       longitud = CASE WHEN EXCLUDED.distancia_m < v.distancia_m OR v.distancia_m IS NULL THEN coalesce(EXCLUDED.longitud, v.longitud) ELSE v.longitud END,
       distancia_m = LEAST(v.distancia_m, EXCLUDED.distancia_m),
       en_liceo = CASE
         WHEN v.en_liceo IS TRUE OR EXCLUDED.en_liceo IS TRUE THEN true
         WHEN v.en_liceo IS NULL AND EXCLUDED.en_liceo IS NULL THEN NULL
         ELSE false
       END
     RETURNING id, en_liceo, distancia_m`,
    [
      bloque.liceo_id,
      c.profesorId,
      momento.fecha,
      c.tema || "Habitudes",
      tandaDeHora(bloque.hora_inicio),
      Math.max(0, c.estudiantes),
      c.observaciones || null,
      c.fotos,
      c.posicion?.lat ?? null,
      c.posicion?.lng ?? null,
      c.horarioId,
      distancia_m,
      en_liceo,
    ],
  );

  return { ok: true, id: fila!.id, en_liceo: fila!.en_liceo, distancia_m: fila!.distancia_m };
}
