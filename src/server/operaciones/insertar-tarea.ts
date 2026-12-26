import type { PoolClient } from "pg";

export type TareaNueva = {
  titulo: string;
  descripcion: string;
  proyectoId?: string;
  actividadId?: string;
  visibilidad?: string;
  prioridad?: string;
  /** `YYYY-MM-DD` o vacío. */
  limite: string;
  vinculo?: { tipo: string; id: string } | null;
  asignados: string[];
  asignadoPor: string;
  metadata?: Record<string, string>;
};

/** Las cuatro tablas de una tarea nueva, dentro de la transacción de quien llama. Los permisos se miran antes. */
export async function insertarTarea(cliente: PoolClient, t: TareaNueva): Promise<string> {
  const { rows } = await cliente.query<{ id: string }>(
    `INSERT INTO tarea
            (titulo, descripcion, proyecto_id, actividad_id, visibilidad, prioridad, fecha_limite, estado, entidad_tipo, entidad_id, metadata)
     VALUES ($1, NULLIF($2, ''), NULLIF($3, '')::uuid, NULLIF($7, '')::uuid, $4, $5,
             NULLIF($6, '')::date, 'por_hacer', $8, $9::uuid, $10::jsonb)
     RETURNING id`,
    [
      t.titulo, t.descripcion, t.proyectoId ?? "", t.visibilidad ?? "asignados", t.prioridad ?? "media", t.limite, t.actividadId ?? "",
      t.vinculo?.tipo ?? null, t.vinculo?.id ?? null, JSON.stringify(t.metadata ?? {}),
    ],
  );
  const tareaId = rows[0]?.id;

  if (!tareaId) throw new Error("la tarea no devolvió id");

  if (t.asignados.length > 0) {
    /*
     * `SELECT ... FROM usuario WHERE id = ANY($2) AND activo` en vez de un
     * INSERT con la lista tal cual: así un id que no existe, o el de una
     * cuenta desactivada, simplemente no produce fila. Sin esto, un
     * formulario manipulado dejaría asignaciones apuntando a nadie.
     */
    await cliente.query(
      `INSERT INTO tarea_asignado (tarea_id, usuario_id, asignado_por)
       SELECT $1, u.id, $3 FROM usuario u
        WHERE u.id = ANY($2::uuid[]) AND u.activo
       ON CONFLICT DO NOTHING`,
      [tareaId, t.asignados, t.asignadoPor],
    );

    // Un aviso por persona. Lleva a la torre y no al tablero: el tablero
    // pide `operaciones.leer`, y a Habitudes, contabilidad o el chofer el
    // aviso los devolvía a su portal sin ver la tarea. La torre es de todos.
    await cliente.query(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT u.id, $2, $3, 'tarea', '/bandeja?tab=tareas'
         FROM usuario u
        WHERE u.id = ANY($1::uuid[]) AND u.activo`,
      [t.asignados, t.titulo, t.descripcion || t.titulo],
    );
  }

  // El evento solo si hay fecha: `evento.fecha` es NOT NULL y una tarea sin
  // fecha límite no tiene día en el calendario.
  if (t.limite) {
    await cliente.query(
      `INSERT INTO evento (titulo, descripcion, tipo, fecha, estado, tarea_id, audiencia)
       VALUES ($1, NULLIF($2, ''), 'administrativo', $3::date, 'programado', $4, 'personal')`,
      [t.titulo, t.descripcion, t.limite, tareaId],
    );
  }

  return tareaId;
}

/** Deshacer: retira una tarea recién creada con lo que colgaba de ella. */
export async function retirarTarea(cliente: PoolClient, id: string): Promise<void> {
  await cliente.query("DELETE FROM evento WHERE tarea_id = $1", [id]);
  await cliente.query("DELETE FROM tarea_asignado WHERE tarea_id = $1", [id]);
  await cliente.query("DELETE FROM tarea WHERE id = $1", [id]);
}
