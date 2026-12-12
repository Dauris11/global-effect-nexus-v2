"use server";

import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { procesarEntrevista, type EstadoEntrevista } from "@/server/ia/entrevista-nucleo";

export type { EstadoEntrevista };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Cierra una entrevista de ingreso desde el expediente: guarda la transcripción en el historial del estudiante y
 * devuelve lo que la IA propone para la ficha. Como el expediente en papel, **no toca el expediente**: la persona
 * revisa los campos en el formulario y guarda con `actualizarExpediente`. Misma puerta que editar el expediente,
 * más `ia.usar`. Desde Habitudes la puerta es otra: `entrevistaReclutadoAction`.
 */
export async function cerrarEntrevistaAction(estudianteId: string, transcripcion: string): Promise<EstadoEntrevista> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir") || !usuarioTienePermiso(usuario, "ia.usar")) return { estado: "no_permitido" };
  if (!UUID.test(estudianteId) || typeof transcripcion !== "string") return { estado: "invalida" };

  const existe = await consultarUna<{ id: string }>(`SELECT id FROM estudiante WHERE id = $1`, [estudianteId]);

  if (!existe) return { estado: "invalida" };

  return procesarEntrevista(estudianteId, transcripcion, usuario.id);
}
