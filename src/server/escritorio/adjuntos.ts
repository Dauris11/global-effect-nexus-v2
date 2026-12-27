import { createHash } from "node:crypto";

import { esUuid } from "@/lib/contabilidad/formato";
import { consultarUna } from "@/lib/db";
import { subirDesdeApp } from "@/lib/supabase/almacen";

/**
 * La foto de un recibo o de una factura anotada sin internet. Sube antes que su registro, sola: el cuerpo de una petición
 * tiene tope en Vercel. La ruta la arma siempre el servidor con la persona de la sesión, la operación y el contenido:
 * repetir la subida pisa los mismos bytes, y nadie puede señalar el archivo de otra persona.
 */

/** Por debajo de los 4,5 MB que admite una petición. La app ya encoge las fotos antes de guardarlas. */
export const MAXIMO_FOTO = 4 * 1024 * 1024;

const FORMATOS = [
  { mime: "image/jpeg", extension: "jpg", firma: [0xff, 0xd8, 0xff] },
  { mime: "image/png", extension: "png", firma: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "application/pdf", extension: "pdf", firma: [0x25, 0x50, 0x44, 0x46] },
] as const;

/** Dónde vive el recibo de cada clase: donde lo buscan sus pantallas. */
const BUCKET: Record<string, "contabilidad" | "documentos"> = { caja_chica_gasto: "contabilidad", factura_borrador: "contabilidad", combustible: "documentos" };

export type AdjuntoDeApp = { ruta: string; nombre: string; mime: string; tamano: number; sha256: string };

const rutaDe = (usuarioId: string, tipo: string, operacion: string, sha256: string, extension: string) =>
  `${BUCKET[tipo] === "documentos" ? "combustible" : "escritorio"}/${usuarioId}/${operacion}-${sha256}.${extension}`;

export async function guardarAdjunto(usuarioId: string, tipo: string, operacion: string, bytes: Uint8Array<ArrayBuffer>): Promise<{ sha256: string } | { error: "foto_invalida" | "error" }> {
  const bucket = BUCKET[tipo];
  // El formato sale de los primeros bytes, no de lo que diga la app.
  const formato = FORMATOS.find((f) => f.firma.every((b, i) => bytes[i] === b));
  if (!bucket || !esUuid(operacion) || !formato || bytes.length > MAXIMO_FOTO) return { error: "foto_invalida" };

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const subida = await subirDesdeApp(bucket, rutaDe(usuarioId, tipo, operacion, sha256, formato.extension), new File([bytes], "foto", { type: formato.mime }));
  return subida.ok ? { sha256 } : { error: "error" };
}

/** Comprueba que la foto que dice llevar una operación subió de verdad, y con esa persona. */
export async function adjuntoSubido(usuarioId: string, tipo: string, operacion: string, dato: Record<string, unknown>): Promise<AdjuntoDeApp | null> {
  const bucket = BUCKET[tipo];
  const sha256 = String(dato.sha256 ?? "");
  const formato = FORMATOS.find((f) => f.mime === dato.mime);
  if (!bucket || !formato || !/^[0-9a-f]{64}$/.test(sha256)) return null;

  const ruta = rutaDe(usuarioId, tipo, operacion, sha256, formato.extension);
  const objeto = await consultarUna<{ tamano: number }>(
    `SELECT coalesce((metadata->>'size')::int, 0) AS tamano FROM storage.objects WHERE bucket_id = $1 AND name = $2`,
    [bucket, ruta],
  );
  return objeto && { ruta, nombre: String(dato.nombre ?? "").trim().slice(0, 200) || `recibo.${formato.extension}`, mime: formato.mime, tamano: objeto.tamano, sha256 };
}
