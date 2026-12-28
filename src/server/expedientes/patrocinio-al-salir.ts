import type { PoolClient } from "pg";

import { consultar } from "@/lib/db";
import { esSalida } from "@/lib/expedientes";
import { notificarUsuario } from "@/server/compartidos/notificaciones";

/**
 * El patrocinio de quien sale de la Fundación. Nunca se cierra solo: lo decide la persona que cambia la situación y, si
 * queda abierto, Administración se entera por cualquier camino (expediente, tablero, Elly o el flujo de ingreso).
 */

/** Cierra la beca activa y suelta el espejo `estudiante.patrocinador_id`. Devuelve su id, o `null` si no había. */
export async function cerrarPatrocinio(cliente: Pick<PoolClient, "query">, estudianteId: string, fecha: string): Promise<string | null> {
  const { rows } = await cliente.query<{ id: string }>(
    // Una beca no puede terminar antes de empezar, aunque la salida se registre con fecha anterior.
    `UPDATE asignacion_beca SET estado = 'finalizado', fecha_fin = greatest($2::date, fecha_inicio)
      WHERE estudiante_id = $1 AND estado = 'activo' RETURNING id`,
    [estudianteId, fecha],
  );

  if (!rows[0]) return null;
  await cliente.query(`UPDATE estudiante SET patrocinador_id = NULL WHERE id = $1`, [estudianteId]);

  return rows[0].id;
}

/** Tras guardar el cambio. No hace nada si el estudiante sigue dentro o si no tiene beca vigente. */
export async function avisarPatrocinioVigente(estudianteId: string, nuevo: string): Promise<void> {
  if (!esSalida(nuevo)) return;

  try {
    const beca = await consultar<{ patrocinador: string; estudiante: string }>(
      `SELECT p.nombre AS patrocinador, e.nombre AS estudiante
         FROM asignacion_beca a JOIN patrocinador p ON p.id = a.patrocinador_id JOIN estudiante e ON e.id = a.estudiante_id
        WHERE a.estudiante_id = $1 AND a.estado = 'activo'`,
      [estudianteId],
    );

    if (beca.length === 0) return;

    const admins = await consultar<{ id: string }>(
      `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre IN ('admin', 'owner')`,
    );

    for (const a of admins) {
      await notificarUsuario({
        usuarioId: a.id,
        titulo: "Estudiante fuera del programa con beca vigente",
        mensaje: `${beca[0].estudiante} pasó a «${nuevo}» y todavía tiene la beca de ${beca.map((b) => b.patrocinador).join(", ")}. Revisa si hay que terminarla.`,
        tipo: "alerta",
        enlace: `/estudiantes/expedientes/${estudianteId}?seccion=followUp`,
      });
    }
  } catch (error) {
    console.error("[expedientes] no se pudo avisar de la beca vigente", error);
  }
}
