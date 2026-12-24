import type { PoolClient } from "pg";

export type ResultadoReasignar = "ok" | "ya_cambio" | "invalido";

/**
 * Pasa una tarea de una persona a otra, sin tocar a las demás asignadas. Aparte de la acción para probarla contra la
 * base sin dejar rastro (`scripts/probar-reasignar-tarea-bd.ts`).
 *
 * El `DELETE` va primero y manda: si ya no la tenía (otro la reasignó o la terminó mientras tanto), no se le carga a
 * nadie una tarea de más.
 */
export async function pasarTarea(
  cliente: Pick<PoolClient, "query">,
  datos: { tareaId: string; de: string; a: string; por: string },
): Promise<ResultadoReasignar> {
  if (datos.de === datos.a) return "invalido";

  // Las mismas personas que ofrece `usuariosAsignables`: un id puesto a mano no puede cargarle la tarea a un estudiante.
  const destino = await cliente.query(
    `SELECT 1 FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.id = $1 AND u.activo AND r.nombre NOT IN ('estudiante', 'developer')`,
    [datos.a],
  );
  if (!destino.rowCount) return "invalido";

  const { rows } = await cliente.query<{ titulo: string }>(
    `DELETE FROM tarea_asignado ta
      USING tarea t
      WHERE t.id = ta.tarea_id AND ta.tarea_id = $1 AND ta.usuario_id = $2
        AND t.estado NOT IN ('completada', 'cancelada')
      RETURNING t.titulo`,
    [datos.tareaId, datos.de],
  );
  if (!rows[0]) return "ya_cambio";

  const nueva = await cliente.query(
    `INSERT INTO tarea_asignado (tarea_id, usuario_id, asignado_por) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [datos.tareaId, datos.a, datos.por],
  );

  // Si ya estaba entre las asignadas no hay nada nuevo que avisarle.
  if (nueva.rowCount) {
    await cliente.query(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $2, 'tarea', '/proyectos/mis-tareas')`,
      [datos.a, rows[0].titulo],
    );
  }

  return "ok";
}
