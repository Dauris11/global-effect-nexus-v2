import { consultarUna } from "@/lib/db";
import { evaluarUbicacion } from "@/lib/habitudes-horario";

/**
 * La visita de un facilitador que todavía admite cambios: su borrador, que se termina, o la que ya registró y no se ha
 * auditado, a la que solo se le añaden fotos. Sin Next, para probarla contra la base.
 */
export const MAXIMO_FOTOS_VISITA = 8;
const SQL_SUYA_CON_SITIO = `id = $1 AND facilitador_id = $2 AND cardinality(fotos_urls) + cardinality($3::text[]) <= ${MAXIMO_FOTOS_VISITA}`;

export type VisitaPropia = {
  id: string;
  estado: "borrador" | "completada";
  liceo_id: string;
  liceo: string;
  fecha: string;
  tema: string;
  tanda: string;
  estudiantes: number;
  observaciones: string | null;
  fotos: number;
};

export async function visitaPropiaAbierta(visitaId: string, usuarioId: string): Promise<VisitaPropia | null> {
  return consultarUna<VisitaPropia>(
    `SELECT v.id, v.estado, v.liceo_id, l.nombre AS liceo, to_char(v.fecha_visita, 'YYYY-MM-DD') AS fecha,
            v.tema_impartido AS tema, v.tanda, v.estudiantes_impactados AS estudiantes, v.observaciones,
            cardinality(v.fotos_urls) AS fotos
       FROM habitudes_visita_evidencia v JOIN habitudes_liceo l ON l.id = v.liceo_id
      WHERE v.id = $1 AND v.facilitador_id = $2 AND v.estado IN ('borrador', 'completada')`,
    [visitaId, usuarioId],
  );
}

export type DatosVisita = {
  liceoId: string;
  fecha: string;
  tema: string;
  tanda: string;
  estudiantes: number;
  observaciones: string;
  posicion: { lat: number; lng: number } | null;
};

/**
 * Qué se guarda de la posición. Solo cuenta si la visita es de hoy: dónde está el profesor ahora no prueba dónde estuvo
 * ayer. Sin posición tampoco hay veredicto (en la visita, a diferencia de la clase del horario, compartirla es opcional).
 */
async function ubicacionDeVisita({ liceoId, fecha, posicion }: DatosVisita) {
  const nada = { lat: null, lng: null, distancia_m: null, en_liceo: null };

  if (!posicion) return nada;
  const liceo = await consultarUna<{ lat: number | null; lng: number | null; es_hoy: boolean }>(
    `SELECT latitud::float8 AS lat, longitud::float8 AS lng, $2::date = (now() AT TIME ZONE 'America/Santo_Domingo')::date AS es_hoy
       FROM habitudes_liceo WHERE id = $1`,
    [liceoId, fecha],
  );

  return liceo?.es_hoy ? { ...posicion, ...evaluarUbicacion(liceo, posicion) } : nada;
}

export async function crearVisitaPropia(usuarioId: string, fotos: string[], datos: DatosVisita): Promise<string | null> {
  const u = await ubicacionDeVisita(datos);
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO habitudes_visita_evidencia (
       liceo_id, facilitador_id, fecha_visita, tema_impartido, tanda, estudiantes_impactados, observaciones, fotos_urls, estado,
       latitud, longitud, distancia_m, en_liceo
     ) VALUES ($1, $2, $3::date, $4, $5, $6, NULLIF($7, ''), $8, 'completada', $9, $10, $11, $12)
     RETURNING id`,
    [datos.liceoId, usuarioId, datos.fecha, datos.tema, datos.tanda, datos.estudiantes, datos.observaciones, fotos, u.lat, u.lng, u.distancia_m, u.en_liceo],
  );

  return fila?.id ?? null;
}

/**
 * Guarda los cambios. Con `datos` termina el borrador; sin ellos solo suma fotos a una registrada. Las condiciones van en
 * el UPDATE porque entre abrir el formulario y enviarlo la visita pudo auditarse o completarse en otro teléfono.
 */
export async function guardarVisitaPropia(visitaId: string, usuarioId: string, fotos: string[], datos: DatosVisita | null): Promise<boolean> {
  const u = datos && (await ubicacionDeVisita(datos));
  const fila = datos && u
    ? await consultarUna<{ id: string }>(
        `UPDATE habitudes_visita_evidencia
            SET fotos_urls = fotos_urls || $3::text[], estado = 'completada', liceo_id = $4, fecha_visita = $5::date,
                tema_impartido = $6, tanda = $7, estudiantes_impactados = $8, observaciones = NULLIF($9, ''),
                latitud = COALESCE($10, latitud), longitud = COALESCE($11, longitud), distancia_m = $12, en_liceo = $13
          WHERE ${SQL_SUYA_CON_SITIO} AND estado = 'borrador'
          RETURNING id`,
        [visitaId, usuarioId, fotos, datos.liceoId, datos.fecha, datos.tema, datos.tanda, datos.estudiantes, datos.observaciones, u.lat, u.lng, u.distancia_m, u.en_liceo],
      )
    : await consultarUna<{ id: string }>(
        `UPDATE habitudes_visita_evidencia SET fotos_urls = fotos_urls || $3::text[]
          WHERE ${SQL_SUYA_CON_SITIO} AND estado = 'completada' AND cardinality($3::text[]) > 0
          RETURNING id`,
        [visitaId, usuarioId, fotos],
      );

  return Boolean(fila);
}
