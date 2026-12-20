import { randomUUID } from "node:crypto";

import { consultarUna } from "@/lib/db";
import { subirMaterial } from "@/lib/supabase/almacen";
import { revisarArchivoEntrega, type ArchivoRevisado } from "@/server/compartidos/archivo-entrega";
import { leerArchivo } from "@/server/subidas/leer";

/**
 * El archivo que el docente adjunta como la tarea misma (el enunciado en PDF, una imagen, un Word o un ZIP).
 * Lo usan crear y editar una tarea. Aquí solo se revisa y se sube: quién puede hacerlo lo decide la acción.
 */

const FORMATOS_ADJUNTO = ["pdf", "png", "jpg", "jpeg", "docx", "zip"] as const;
/** Por debajo del `bodySizeLimit` de las acciones (12 MB en next.config). */
const MAXIMO_MB_ADJUNTO = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Adjunto = {
  archivo: File;
  revisado: Extract<ArchivoRevisado, { ok: true }>;
  /** Borra la copia del bucket temporal; la acción lo llama cuando la tarea ya quedó con su archivo. */
  soltar: () => Promise<void>;
} | null;
/** `error`: la referencia de subida no era de esta persona, caducó o no terminó de subir. */
export type ErrorAdjunto = "formato_no_admitido" | "zip_ejecutable" | "muy_grande" | "error";

/**
 * Revisa el campo `adjunto` ANTES de tocar la base: formato, tamaño y, si es ZIP, que no traiga programas.
 * Llega como referencia de subida directa (`CampoArchivo`) o como `File` de los de antes; `leerArchivo` entrega
 * los bytes reales en los dos casos, así que la revisión no cambia.
 */
export async function revisarAdjunto(datos: FormData, usuarioId: string): Promise<Adjunto | { error: ErrorAdjunto }> {
  const { archivo, invalido, soltar } = await leerArchivo(datos, "adjunto", usuarioId);
  if (invalido) return { error: "error" };
  if (!archivo) return null;
  const revisado = await revisarArchivoEntrega(archivo, FORMATOS_ADJUNTO, MAXIMO_MB_ADJUNTO);
  return revisado.ok ? { archivo, revisado, soltar } : { error: revisado.motivo };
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
