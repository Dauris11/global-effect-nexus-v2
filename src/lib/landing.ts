/** Anuncios y fondo de la portada: lo que comparten servidor, panel y portada (0229). */

export type TipoMedio = "imagen" | "video";

export type AnuncioPortada = {
  id: string;
  titulo: string;
  texto: string | null;
  medio: { url: string; tipo: TipoMedio } | null;
  /** Falso: la imagen ya trae el texto y se enseña entera, sin título encima. */
  mostrarTexto: boolean;
  boton: string | null;
  enlace: string | null;
};

/** `null` en una URL: el archivo original del portal. */
export type FondoPortada = { tipo: "video" | "foto"; video: string | null; foto: string | null };

export const FONDO_ORIGINAL: FondoPortada = { tipo: "video", video: null, foto: null };

export const EXTENSIONES_IMAGEN = ["jpg", "jpeg", "png", "webp"] as const;
export const EXTENSIONES_VIDEO = ["mp4", "webm"] as const;

/**
 * Ruta interna o URL con TLS: acaba en un `href` público y `javascript:` ahí sería un XSS servido a todos. Con
 * `//sitio` o `/\sitio` el navegador también sale del portal.
 */
export function enlaceValido(valor: string): boolean {
  return /^\/(?![/\\])/.test(valor) || valor.startsWith("https://");
}

/** Lo que dicen los bytes, no el nombre ni el tipo que mandó el navegador. */
export function medioPorBytes(b: Uint8Array): { tipo: TipoMedio; mime: string; extension: string } | null {
  const texto = (desde: number, hasta: number) => String.fromCharCode(...b.subarray(desde, hasta));

  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { tipo: "imagen", mime: "image/jpeg", extension: "jpg" };
  if (b[0] === 0x89 && texto(1, 4) === "PNG") return { tipo: "imagen", mime: "image/png", extension: "png" };
  if (texto(0, 4) === "RIFF" && texto(8, 12) === "WEBP") return { tipo: "imagen", mime: "image/webp", extension: "webp" };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { tipo: "video", mime: "video/webm", extension: "webm" };
  // `ftypqt` es un .mov de iPhone: fuera de Safari no se reproduce.
  if (texto(4, 8) === "ftyp" && texto(8, 10) !== "qt") return { tipo: "video", mime: "video/mp4", extension: "mp4" };

  return null;
}
