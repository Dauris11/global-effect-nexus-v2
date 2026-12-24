/** `@napi-rs/canvas` es código nativo y en Cloudflare no corre: las portadas de PDF salen sin miniatura. */
export function createCanvas(): never {
  throw new Error("El lienzo nativo no existe en Cloudflare.");
}
