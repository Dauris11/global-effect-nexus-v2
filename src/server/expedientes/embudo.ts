import { SQL_LICEO_DE_ESTUDIANTE } from "@/server/habitudes/profesores";
import "server-only";

import { requerirPermiso } from "@/lib/auth";
import { consultar } from "@/lib/db";

export const ESTADOS_EMBUDO = ["reclutado", "postulado", "academia_liderazgo", "activo", "retirado"] as const;
export type EstadoEmbudo = (typeof ESTADOS_EMBUDO)[number];

export type TarjetaEmbudo = {
  id: string;
  nombre: string;
  estado: EstadoEmbudo;
  liceo: string | null;
  reclutador: string | null;
  /** Desde cuándo está en su etapa (último cambio, o el alta si nunca cambió). */
  desde: string;
  tieneUniversidad: boolean;
};

/**
 * El tablero del reclutamiento (dic 2026): todos los que vienen del reclutamiento de Habitudes, de reclutado a
 * becado activo. Activos y retirados solo los que llegaron por ese camino (reclutador o visita): el tablero es del
 * reclutamiento, no la lista de todos los becados.
 */
export async function tableroEmbudo(): Promise<TarjetaEmbudo[]> {
  await requerirPermiso("expedientes.leer");

  return consultar<TarjetaEmbudo>(
    `SELECT e.id::text AS id, e.nombre, e.estado::text AS estado,
            coalesce(l.nombre, nullif(e.centro_educativo, '')) AS liceo,
            coalesce(ur.nombre, e.facilitador_habitudes) AS reclutador,
            to_char(coalesce((SELECT max(coalesce(ee.fecha_efectiva, (ee.creado_en AT TIME ZONE 'America/Santo_Domingo')::date))
                                FROM estudiante_etapa ee WHERE ee.estudiante_id = e.id),
                             (e.created_at AT TIME ZONE 'America/Santo_Domingo')::date), 'YYYY-MM-DD') AS desde,
            (e.universidad_id IS NOT NULL AND e.carrera_id IS NOT NULL AND e.pensum_id IS NOT NULL AND e.matricula IS NOT NULL) AS "tieneUniversidad"
       FROM estudiante e
       LEFT JOIN habitudes_liceo l ON l.id = ${SQL_LICEO_DE_ESTUDIANTE}
       LEFT JOIN usuario ur ON ur.id = e.reclutado_por
      WHERE e.estado::text = ANY($1::text[])
        AND (e.estado::text IN ('reclutado', 'postulado', 'academia_liderazgo')
             OR e.reclutado_por IS NOT NULL OR e.visita_reclutamiento_id IS NOT NULL)
      ORDER BY e.nombre`,
    [ESTADOS_EMBUDO],
  );
}
