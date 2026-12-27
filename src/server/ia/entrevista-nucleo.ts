import "server-only";

import { registrar } from "@/lib/auditoria";
import { consultar, consultarUna } from "@/lib/db";
import type { ExpedienteLeido } from "@/lib/expediente-papel";
import { extraerDeEntrevista, MAXIMO_TRANSCRIPCION } from "@/server/ia/entrevista";

export type EstadoEntrevista =
  | { estado: "ok"; leido: ExpedienteLeido }
  | { estado: "no_permitido" | "invalida" | "vacia" | "sin_clave" | "error" };

/**
 * Lo común a cerrar una entrevista desde el expediente (Administración) y desde la ficha de reclutamiento
 * (Habitudes): cada acción pone SU puerta antes de llamar aquí. Con estudiante, la transcripción se guarda en su
 * historial aunque la extracción falle (lo dicho no se pierde); sin estudiante (ficha nueva aún sin guardar) solo
 * se extrae, y la transcripción se guarda al guardar la ficha.
 */
export async function procesarEntrevista(estudianteId: string | null, transcripcion: string, usuarioId: string): Promise<EstadoEntrevista> {
  const texto = transcripcion.trim().slice(0, MAXIMO_TRANSCRIPCION);

  if (!texto) return { estado: "vacia" };

  const r = await extraerDeEntrevista(texto, usuarioId);

  if (estudianteId) await guardarTranscripcion(estudianteId, texto, r.estado === "ok" ? r.leido : null, usuarioId);

  return r.estado === "ok" ? { estado: "ok", leido: r.leido } : { estado: r.estado };
}

export async function guardarTranscripcion(estudianteId: string, transcripcion: string, leido: ExpedienteLeido | null, usuarioId: string) {
  const texto = transcripcion.trim().slice(0, MAXIMO_TRANSCRIPCION);

  if (!texto) return;
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO entrevista_ingreso (estudiante_id, transcripcion, datos, realizada_por)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [estudianteId, texto, leido ? JSON.stringify(leido) : null, usuarioId],
  );

  await registrar({
    usuarioId,
    accion: "expediente.entrevista_ingreso",
    entidad: "estudiante",
    entidadId: estudianteId,
    datos: { entrevista: fila?.id ?? null, caracteres: texto.length, datos_propuestos: leido?.leidos ?? 0 },
  });
}

export type EntrevistaGuardada = { id: string; fecha: string; por: string | null; transcripcion: string; datos: number };

/** El historial de entrevistas de un estudiante. Quien llama ya comprobó que puede ver a ese estudiante. */
export async function entrevistasDelEstudiante(estudianteId: string): Promise<EntrevistaGuardada[]> {
  return consultar<EntrevistaGuardada>(
    `SELECT ei.id::text AS id,
            to_char(ei.created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') AS fecha,
            u.nombre AS por, ei.transcripcion,
            coalesce((ei.datos ->> 'leidos')::int, 0) AS datos
       FROM entrevista_ingreso ei
       LEFT JOIN usuario u ON u.id = ei.realizada_por
      WHERE ei.estudiante_id = $1
      ORDER BY ei.created_at DESC
      LIMIT 20`,
    [estudianteId],
  );
}
