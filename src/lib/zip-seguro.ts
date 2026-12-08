import JSZip from "jszip";

/**
 * ¿Es un ZIP que se puede guardar? Se llama en el servidor (acción de entrega), antes de subirlo al bucket.
 *
 * No se fía del tipo que manda el navegador: Windows lo envía vacío o como `x-zip-compressed`. Se miran los
 * primeros bytes (`PK\x03\x04`) y se abre el índice para rechazar ejecutables: un bucket donde entra cualquier
 * cosa es donde alguien deja un `.exe` para el docente que lo descarga. Tampoco se aceptan rutas que suben de
 * carpeta (`../`) ni índices absurdos (bombas de compresión).
 */
const EXTENSIONES_PELIGROSAS = new Set([
  "exe", "msi", "bat", "cmd", "com", "scr", "pif", "cpl", "vbs", "vbe", "js", "jse", "wsf", "wsh",
  "ps1", "psm1", "sh", "jar", "apk", "app", "dmg", "pkg", "deb", "rpm", "dll", "lnk", "reg", "hta",
]);
const MAXIMO_ARCHIVOS = 500;
const MAXIMO_DESCOMPRIMIDO = 200 * 1024 * 1024;

export type ResultadoZip = { ok: true } | { ok: false; motivo: "no_es_zip" | "ejecutable" | "demasiado" };

export async function revisarZip(archivo: File): Promise<ResultadoZip> {
  const bytes = new Uint8Array(await archivo.arrayBuffer());

  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    return { ok: false, motivo: "no_es_zip" };
  }

  let zip: JSZip;

  try {
    zip = await JSZip.loadAsync(bytes, { checkCRC32: false });
  } catch {
    return { ok: false, motivo: "no_es_zip" };
  }

  const entradas = Object.values(zip.files);

  if (entradas.length > MAXIMO_ARCHIVOS) return { ok: false, motivo: "demasiado" };

  let total = 0;

  for (const e of entradas) {
    const nombre = e.name.replace(/\\/g, "/");

    if (nombre.startsWith("/") || nombre.split("/").includes("..")) return { ok: false, motivo: "ejecutable" };
    if (e.dir) continue;
    const extension = nombre.split(".").pop()?.toLowerCase() ?? "";

    if (EXTENSIONES_PELIGROSAS.has(extension)) return { ok: false, motivo: "ejecutable" };
    // Tamaño declarado en el índice (sin descomprimir): basta para frenar una bomba.
    total += (e as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (total > MAXIMO_DESCOMPRIMIDO) return { ok: false, motivo: "demasiado" };
  }

  return { ok: true };
}
