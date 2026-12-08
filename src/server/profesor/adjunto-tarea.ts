import { randomUUID } from "node:crypto";

import { consultarUna } from "@/lib/db";
import { subirMaterial } from "@/lib/supabase/almacen";
import { revisarArchivoEntrega, type ArchivoRevisado } from "@/server/compartidos/archivo-entrega";

/**
 * El archivo que el docente adjunta como la tarea misma (el enunciado en PDF, una imagen, un Word o un ZIP).
 * Lo usan crear y editar una tarea. Aquí solo se revisa y se sube: quién puede hacerlo lo decide la acción.
 */

const FORMATOS_ADJUNTO = ["pdf", "png", "jpg", "jpeg", "docx", "zip"] as const;
/** Por debajo del `bodySizeLimit` de las acciones (12 MB en next.config). */
const MAXIMO_MB_ADJUNTO = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Adjunto = { archivo: File; revisado: Extract<ArchivoRevisado, { ok: true }> } | null;
export type ErrorAdjunto = "formato_no_admitido" | "zip_ejecutable" | "muy_grande";

/** Revisa el campo `adjunto` ANTES de tocar la base: formato, tamaño y, si es ZIP, que no traiga programas. */
export async function revisarAdjunto(datos: FormData): Promise<Adjunto | { error: ErrorAdjunto }> {
  const archivo = datos.get("adjunto");
  if (!(archivo instanceof File) || archivo.size === 0) return null;
  const revisado = await revisarArchivoEntrega(archivo, FORMATOS_ADJUNTO, MAXIMO_MB_ADJUNTO);
  return revisado.ok ? { archivo, revisado } : { error: revisado.motivo };
}

/** Sube el adjunto de una tarea que ya existe y devuelve su ruta en el bucket, o null si falló. */
export async function subirArchivoDeTarea(asignacionId: string, adjunto: NonNullable<Adjunto>): Promise<string | null> {
  const ruta = `tareas-docente/${asignacionId}/${randomUUID()}.${adjunto.revisado.extension}`;
  const subida = await subirMaterial(ruta, adjunto.archivo, adjunto.revisado.tipo);
  return subida.ok ? ruta : null;
}

/** La ruta del archivo de la plantilla elegida (campo `plantilla`), solo si es de esta persona. */
export async function archivoDePlantilla(datos: FormData, usuarioId: string): Promise<string | null> {
  const id = String(datos.get("plantilla") ?? "");
  if (!UUID.test(id)) return null;
  const fila = await consultarUna<{ archivo_ruta: string | null }>(
    `SELECT archivo_ruta FROM tarea_plantilla WHERE id = $1 AND usuario_id = $2`,
    [id, usuarioId],
  );
  return fila?.archivo_ruta ?? null;
}
