import type { PoolClient } from "pg";

import { registrar } from "@/lib/auditoria";
import { consultar } from "@/lib/db";
import { esSalida } from "@/lib/expedientes";
import { notificarUsuario } from "@/server/compartidos/notificaciones";

type Cliente = Pick<PoolClient, "query">;

/**
 * Lo que pasa cuando alguien sale de la Fundación (27 dic 2026): pierde la beca, así que su patrocinio se cierra, libera
 * su cupo de Global Effect 360 y deja de salir en las listas de sus docentes. Es una regla, no una opción de quien cambia
 * la situación, y vale por cualquier camino. Nada se borra: la beca queda con su fecha de fin y las clases, como retiradas
 * con su asistencia y sus entregas. Lo ya aprobado o reprobado no se toca.
 */
export type Salida = { becas: string[]; patrocinadores: string[]; clases360: number; materias: number };

/** Cierra la beca activa y suelta el espejo `estudiante.patrocinador_id`. Devuelve sus ids: vacío si no había. */
export async function cerrarPatrocinio(cliente: Cliente, estudianteId: string, fecha: string): Promise<{ id: string; patrocinador: string }[]> {
  const { rows } = await cliente.query<{ id: string; patrocinador: string }>(
    // Una beca no puede terminar antes de empezar, aunque la salida se registre con fecha anterior.
    `UPDATE asignacion_beca a SET estado = 'finalizado', fecha_fin = greatest($2::date, a.fecha_inicio)
       FROM patrocinador p
      WHERE p.id = a.patrocinador_id AND a.estudiante_id = $1 AND a.estado = 'activo'
      RETURNING a.id, p.nombre AS patrocinador`,
    [estudianteId, fecha],
  );

  if (rows.length > 0) await cliente.query(`UPDATE estudiante SET patrocinador_id = NULL WHERE id = $1`, [estudianteId]);

  return rows;
}

/**
 * En la misma transacción que cambia la situación. Devuelve `null` si no es una salida o si ya estaba fuera: volver a
 * guardar la ficha de quien salió antes no cierra nada por sorpresa.
 */
export async function aplicarSalida(cliente: Cliente, estudianteId: string, anterior: string, nuevo: string, fecha: string): Promise<Salida | null> {
  if (!esSalida(nuevo) || esSalida(anterior)) return null;

  const becas = await cerrarPatrocinio(cliente, estudianteId, fecha);
  const clases = await cliente.query(
    `UPDATE inscripcion_360 SET estado = 'retirada' WHERE estudiante_id = $1 AND estado IN ('prematriculada', 'cursando')`,
    [estudianteId],
  );
  const materias = await cliente.query(`UPDATE inscripcion SET estado = 'retirada', updated_at = now() WHERE estudiante_id = $1 AND estado = 'activa'`, [estudianteId]);

  return { becas: becas.map((b) => b.id), patrocinadores: becas.map((b) => b.patrocinador), clases360: clases.rowCount ?? 0, materias: materias.rowCount ?? 0 };
}

/** Tras guardar: deja constancia y avisa a Administración de cada patrocinio cerrado. A nadie más: ni al patrocinador ni al estudiante. */
export async function anunciarSalida(salida: Salida | null, usuarioId: string, estudianteId: string, nuevo: string): Promise<void> {
  if (!salida) return;

  try {
    for (const beca of salida.becas) {
      await registrar({ usuarioId, accion: "beca.desvinculada", entidad: "asignacion_beca", entidadId: beca, datos: { estudiante: estudianteId, porSituacion: nuevo } });
    }
    if (salida.clases360 + salida.materias > 0) {
      await registrar({
        usuarioId,
        accion: "expediente.clases_liberadas",
        entidad: "estudiante",
        entidadId: estudianteId,
        datos: { clases360: salida.clases360, materias: salida.materias, porSituacion: nuevo },
      });
    }
    if (salida.becas.length === 0) return;

    const [para, ficha] = await Promise.all([
      consultar<{ id: string }>(`SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre IN ('admin', 'owner')`),
      consultar<{ nombre: string }>(`SELECT nombre FROM estudiante WHERE id = $1`, [estudianteId]),
    ]);

    for (const u of para) {
      await notificarUsuario({
        usuarioId: u.id,
        titulo: "Patrocinio cerrado por salida",
        mensaje: `${ficha[0]?.nombre ?? "Un estudiante"} pasó a «${nuevo}»: se cerró su patrocinio de ${salida.patrocinadores.join(", ")}.`,
        tipo: "aviso",
        enlace: `/estudiantes/expedientes/${estudianteId}?seccion=followUp`,
      });
    }
  } catch (error) {
    console.error("[expedientes] no se pudo anunciar la salida", error);
  }
}
