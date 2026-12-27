import { consultarUna } from "@/lib/db";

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
  latitud: number | null;
  longitud: number | null;
};

/**
 * Guarda los cambios. Con `datos` termina el borrador; sin ellos solo suma fotos a una registrada. Las condiciones van en
 * el UPDATE porque entre abrir el formulario y enviarlo la visita pudo auditarse o completarse en otro teléfono.
 */
export async function guardarVisitaPropia(visitaId: string, usuarioId: string, fotos: string[], datos: DatosVisita | null): Promise<boolean> {
  const fila = datos
    ? await consultarUna<{ id: string }>(
        `UPDATE habitudes_visita_evidencia
            SET fotos_urls = fotos_urls || $3::text[], estado = 'completada', liceo_id = $4, fecha_visita = $5::date,
                tema_impartido = $6, tanda = $7, estudiantes_impactados = $8, observaciones = NULLIF($9, ''),
                latitud = COALESCE($10, latitud), longitud = COALESCE($11, longitud)
          WHERE ${SQL_SUYA_CON_SITIO} AND estado = 'borrador'
          RETURNING id`,
        [visitaId, usuarioId, fotos, datos.liceoId, datos.fecha, datos.tema, datos.tanda, datos.estudiantes, datos.observaciones, datos.latitud, datos.longitud],
      )
    : await consultarUna<{ id: string }>(
        `UPDATE habitudes_visita_evidencia SET fotos_urls = fotos_urls || $3::text[]
          WHERE ${SQL_SUYA_CON_SITIO} AND estado = 'completada' AND cardinality($3::text[]) > 0
          RETURNING id`,
        [visitaId, usuarioId, fotos],
      );

  return Boolean(fila);
}
