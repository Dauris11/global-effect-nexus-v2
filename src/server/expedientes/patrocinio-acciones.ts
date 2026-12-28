"use server";

import { requerirPermiso } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";

/** Lo que pregunta el cambio de situación: quién patrocina hoy al estudiante y si quien lo mira puede cerrarlo. Sin el monto. */
export async function patrocinioAbierto(estudianteId: string): Promise<{ patrocinador: string; puedeCerrar: boolean } | null> {
  const usuario = await requerirPermiso("expedientes.escribir");

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(estudianteId)) return null;

  const fila = await consultarUna<{ patrocinador: string }>(
    `SELECT p.nombre AS patrocinador FROM asignacion_beca a JOIN patrocinador p ON p.id = a.patrocinador_id
      WHERE a.estudiante_id = $1 AND a.estado = 'activo' ORDER BY a.fecha_inicio DESC LIMIT 1`,
    [estudianteId],
  );

  return fila && { ...fila, puedeCerrar: usuarioTienePermiso(usuario, "patrocinadores.escribir") };
}
