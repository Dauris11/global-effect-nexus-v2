import type { PoolClient } from "pg";

import { ACCESOS_DEL_EQUIPO } from "@/lib/equipo-contable";
import type { Permiso } from "@/lib/rbac";

/**
 * Deja a la persona exactamente con `elegidos`: retira lo que trae el rol y no se eligió, y concede lo que se eligió y el
 * rol no trae. No comprueba permisos: lo hacen las acciones.
 */
export async function fijarAccesos(cliente: PoolClient, usuarioId: string, elegidos: readonly Permiso[], autorId: string): Promise<void> {
  await cliente.query(
    `DELETE FROM usuario_permiso WHERE usuario_id = $1 AND permiso_id IN (SELECT id FROM permiso WHERE codigo = ANY($2::text[]))`,
    [usuarioId, [...ACCESOS_DEL_EQUIPO]],
  );
  await cliente.query(
    `INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido, motivo, otorgado_por)
     SELECT u.id, p.id, p.codigo = ANY($3::text[]), 'Accesos elegidos por el contable', $4
       FROM usuario u CROSS JOIN permiso p
      WHERE u.id = $1 AND p.codigo = ANY($2::text[])
        AND (p.codigo = ANY($3::text[])) <> EXISTS (SELECT 1 FROM rol_permiso rp WHERE rp.rol_id = u.rol_id AND rp.permiso_id = p.id)`,
    [usuarioId, [...ACCESOS_DEL_EQUIPO], [...elegidos], autorId],
  );
}
