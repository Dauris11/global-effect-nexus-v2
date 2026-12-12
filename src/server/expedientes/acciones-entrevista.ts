"use server";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import type { ExpedienteLeido } from "@/lib/expediente-papel";
import { usuarioTienePermiso } from "@/lib/rbac";
import { extraerDeEntrevista, MAXIMO_TRANSCRIPCION } from "@/server/ia/entrevista";

/**
 * Cierra una entrevista de ingreso: guarda la transcripción en el historial del estudiante y devuelve lo que la IA
 * propone para la ficha. Como el expediente en papel, **no toca el expediente**: la persona revisa los campos en
 * el formulario y guarda con `actualizarExpediente`, que valida como siempre. Misma puerta que editar el expediente.
 */
export type EstadoEntrevista =
  | { estado: "ok"; leido: ExpedienteLeido }
  | { estado: "no_permitido" | "invalida" | "vacia" | "sin_clave" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function cerrarEntrevistaAction(estudianteId: string, transcripcion: string): Promise<EstadoEntrevista> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };
  if (!UUID.test(estudianteId) || typeof transcripcion !== "string") return { estado: "invalida" };

  const texto = transcripcion.trim().slice(0, MAXIMO_TRANSCRIPCION);

  if (!texto) return { estado: "vacia" };

  const existe = await consultarUna<{ id: string }>(`SELECT id FROM estudiante WHERE id = $1`, [estudianteId]);

  if (!existe) return { estado: "invalida" };

  // La transcripción se guarda aunque la extracción falle: lo dicho en la entrevista no se pierde.
  const r = await extraerDeEntrevista(texto);
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO entrevista_ingreso (estudiante_id, transcripcion, datos, realizada_por)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [estudianteId, texto, r.estado === "ok" ? JSON.stringify(r.leido) : null, usuario.id],
  );

  await registrar({
    usuarioId: usuario.id,
    accion: "expediente.entrevista_ingreso",
    entidad: "estudiante",
    entidadId: estudianteId,
    datos: { entrevista: fila?.id ?? null, caracteres: texto.length, datos_propuestos: r.estado === "ok" ? r.leido.leidos : 0 },
  });

  return r.estado === "ok" ? { estado: "ok", leido: r.leido } : { estado: r.estado };
}
