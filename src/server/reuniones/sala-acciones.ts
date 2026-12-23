"use server";

import { getLocale } from "next-intl/server";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { ASISTENCIAS_LISTA, MAXIMO_GRABACIONES_BYTES, TIPOS_GRABACION, type AsistenciaLista, type TipoGrabacion } from "@/lib/reuniones";
import { borrarGrabacion, firmarGrabacion } from "@/lib/supabase/almacen";

import { redactarMinuta } from "./minuta-elly";
import { reunionDeSala } from "./sala";

export type ErrorSala = "sin_permiso" | "sin_ia" | "sin_notas" | "fallo_ia" | "sin_espacio" | "error";

/** Quien dirige la reunión (organizador o `reuniones.gestionar`); para los demás, `null`. */
async function quienDirige(reunionId: string) {
  const usuario = await requerirUsuario();
  const reunion = await reunionDeSala(String(reunionId), usuario);

  return reunion?.dirige ? { usuario, reunion } : null;
}

/** Enciende o apaga las notas de Elly. Con ellas apagadas el servidor no acepta ninguna frase. */
export async function alternarNotasAction(reunionId: string, activas: boolean): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d || !usuarioTienePermiso(d.usuario, "ia.usar")) return { error: "sin_permiso" };
  await consultar("UPDATE reunion SET notas_desde = CASE WHEN $2::boolean THEN coalesce(notas_desde, now()) END WHERE id = $1", [d.reunion.id, activas === true]);
  await registrar({ usuarioId: d.usuario.id, accion: activas ? "reunion.notas_activadas" : "reunion.notas_apagadas", entidad: "reunion", entidadId: d.reunion.id });

  return {};
}

export async function redactarMinutaAction(reunionId: string): Promise<{ texto?: string; error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d || !usuarioTienePermiso(d.usuario, "ia.usar")) return { error: "sin_permiso" };

  return redactarMinuta(d.reunion, d.usuario, (await getLocale()) === "en" ? "en" : "es");
}

/** Pasar lista a mano. Queda marcado como manual: la sala ya no lo cambia sola. */
export async function marcarAsistenciaAction(reunionId: string, participanteId: string, asistencia: AsistenciaLista): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  if (!ASISTENCIAS_LISTA.includes(asistencia)) return { error: "error" };
  const fila = await consultarUna<{ id: string }>(
    "UPDATE reunion_participante SET asistencia = $3, asistencia_manual = true WHERE id::text = $1 AND reunion_id = $2 RETURNING id",
    [String(participanteId), d.reunion.id, asistencia],
  );

  if (!fila) return { error: "error" };
  await registrar({ usuarioId: d.usuario.id, accion: "reunion.asistencia_corregida", entidad: "reunion", entidadId: d.reunion.id, datos: { participante: fila.id, asistencia } });

  return {};
}

export async function iniciarGrabacionAction(reunionId: string, tipo: TipoGrabacion, mime: string): Promise<{ id?: string; error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  const limpio = String(mime).split(";")[0];

  if (!TIPOS_GRABACION.includes(tipo) || ![`${tipo}/webm`, `${tipo}/mp4`].includes(limpio)) return { error: "error" };
  const uso = await consultarUna<{ bytes: number }>("SELECT coalesce(sum(bytes), 0)::float8 AS bytes FROM reunion_grabacion WHERE borrada_en IS NULL");

  // Las grabaciones comparten el espacio con los documentos del portal: antes de llenarlo, se deja de grabar.
  if ((uso?.bytes ?? 0) >= MAXIMO_GRABACIONES_BYTES) return { error: "sin_espacio" };
  const fila = await consultarUna<{ id: string }>("INSERT INTO reunion_grabacion (reunion_id, grabo_id, tipo, mime) VALUES ($1, $2, $3, $4) RETURNING id", [d.reunion.id, d.usuario.id, tipo, limpio]);

  if (!fila) return { error: "error" };
  await registrar({ usuarioId: d.usuario.id, accion: "reunion.grabacion_iniciada", entidad: "reunion", entidadId: d.reunion.id, datos: { grabacion: fila.id, tipo } });

  return { id: fila.id };
}

export async function terminarGrabacionAction(reunionId: string, grabacionId: string): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  await consultar("UPDATE reunion_grabacion SET terminada_en = now() WHERE id::text = $1 AND reunion_id = $2 AND terminada_en IS NULL", [String(grabacionId), d.reunion.id]);

  return {};
}

/** Enlaces de las partes, para quien estuvo convocado o gestiona. Cada vez que alguien la abre queda en la bitácora. */
export async function abrirGrabacionAction(reunionId: string, grabacionId: string): Promise<{ urls?: string[]; error?: ErrorSala }> {
  const usuario = await requerirUsuario();
  const reunion = await reunionDeSala(String(reunionId), usuario);

  if (!reunion) return { error: "sin_permiso" };
  const g = await consultarUna<{ id: string; partes: number }>("SELECT id, partes FROM reunion_grabacion WHERE id::text = $1 AND reunion_id = $2 AND borrada_en IS NULL AND partes > 0", [String(grabacionId), reunion.id]);

  if (!g) return { error: "error" };
  const urls = await firmarGrabacion(Array.from({ length: g.partes }, (_, n) => `${reunion.id}/${g.id}/${n}`));

  if (!urls) return { error: "error" };
  await registrar({ usuarioId: usuario.id, accion: "reunion.grabacion_vista", entidad: "reunion", entidadId: reunion.id, datos: { grabacion: g.id } });

  return { urls };
}

export async function borrarGrabacionAction(reunionId: string, grabacionId: string): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  const g = await consultarUna<{ id: string; partes: number }>("SELECT id, partes FROM reunion_grabacion WHERE id::text = $1 AND reunion_id = $2 AND borrada_en IS NULL", [String(grabacionId), d.reunion.id]);

  // Primero los archivos: si fallan, la fila sigue y se puede reintentar; al revés quedarían voces guardadas sin dueño.
  if (!g || !(await borrarGrabacion(Array.from({ length: g.partes + 1 }, (_, n) => `${d.reunion.id}/${g.id}/${n}`)))) return { error: "error" };
  await consultar("UPDATE reunion_grabacion SET borrada_en = now(), terminada_en = coalesce(terminada_en, now()) WHERE id = $1", [g.id]);
  await registrar({ usuarioId: d.usuario.id, accion: "reunion.grabacion_borrada", entidad: "reunion", entidadId: d.reunion.id, datos: { grabacion: g.id } });

  return {};
}
