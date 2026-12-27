import { pendientesDeRevisar, promediosDelRecord, type GradoLiceo } from "@/lib/record-liceo";

/** Precalificación (0246): lo que comparten la pantalla y el servidor. */

export const ESTADOS_PRECALIFICACION = ["por_leer", "leyendo", "por_revisar", "aprobado"] as const;
export type EstadoPrecalificacion = (typeof ESTADOS_PRECALIFICACION)[number];
export type MotivoPrecalificacion = "sin_clave" | "ilegible" | "parcial" | "error" | "nombre_distinto";

export const MAXIMO_ARCHIVOS_RECORD = 4;
/** El tope de lo que lee la IA (`MAXIMO_DOCUMENTO_OCR`), copiado porque `@/lib/ia` arrastra los modelos al navegador. */
export const MAXIMO_MB_RECORD = 5;
export const EXTENSIONES_RECORD = ["pdf", "jpg", "jpeg", "png", "webp"];
export const MAXIMO_NOMBRES = 60;

/** Una lista pegada: un nombre por línea, sin la numeración que suele traer y sin repetidos. */
export function nombresDeLista(texto: string): string[] {
  const nombres = texto
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:\d+\s*[.)\-]*|[-•*])\s*/, "").replace(/\s+/g, " ").trim().slice(0, 160))
    .filter((l) => l.length >= 3);

  return [...new Set(nombres)].slice(0, MAXIMO_NOMBRES);
}

/** El promedio que cuenta: todas las materias. `null` si falta alguna nota, para no comparar un promedio a medias. */
export function promedioCompleto(grados: readonly GradoLiceo[]): number | null {
  return pendientesDeRevisar(grados).sinNota > 0 ? null : promediosDelRecord(grados).global;
}
