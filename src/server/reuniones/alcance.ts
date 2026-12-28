import type { PoolClient } from "pg";

import { usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";
import { SQL_CANDIDATO_VISIBLE } from "@/server/habitudes/reclutamiento-nucleo";

export type QuienConvoca = UsuarioConPermisos & { id: string; nombre: string };

/**
 * A qué estudiantes puede convocar alguien: con `expedientes.leer`, a todos; un docente, a los de sus clases de 360; un
 * profesor de Habitudes, a los que reclutó. Lo usan la lista del formulario y la acción que guarda: recortar solo la
 * lista no impediría convocar a otro cambiando el id. `e` es `estudiante`; los valores, en `valoresDeAlcance`.
 */
export const SQL_CONVOCABLE = `($1::boolean
   OR (e.estado IN ('reclutado', 'postulado', 'academia_liderazgo') AND ${SQL_CANDIDATO_VISIBLE})
   OR EXISTS (SELECT 1 FROM inscripcion_360 i JOIN materia_360 m ON m.id = i.materia_id
               WHERE $5::boolean AND i.estudiante_id = e.id AND m.docente_id = $3::uuid AND i.estado IN ('prematriculada', 'cursando')))`;

export const valoresDeAlcance = (quien: QuienConvoca) => [
  usuarioTienePermiso(quien, "expedientes.leer"),
  usuarioTienePermiso(quien, "habitudes.supervisar"),
  quien.id,
  quien.nombre,
  usuarioTienePermiso(quien, "docencia.impartir"),
];

export async function puedeConvocar(cliente: Pick<PoolClient, "query">, quien: QuienConvoca, estudiantes: string[]): Promise<boolean> {
  const ids = [...new Set(estudiantes)];

  if (ids.length === 0) return true;
  const { rows } = await cliente.query<{ n: number }>(`SELECT count(*)::int AS n FROM estudiante e WHERE e.id = ANY($6::uuid[]) AND ${SQL_CONVOCABLE}`, [
    ...valoresDeAlcance(quien),
    ids,
  ]);

  return rows[0].n === ids.length;
}
