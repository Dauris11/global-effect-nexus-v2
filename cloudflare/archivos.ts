import { env } from "cloudflare:workers";
import { readFile as leerDeVerdad } from "fs/promises";

export * from "fs/promises";

/**
 * En Cloudflare no hay carpeta `public/` en disco: esos archivos los sirve el propio Worker. El portal los lee con
 * `readFile` (logo de los PDF, mapa de la portada), así que aquí se le piden a él.
 */
export async function leerPublico(ruta: string): Promise<Buffer> {
  const { ASSETS } = env as unknown as { ASSETS: { fetch: (r: string) => Promise<Response> } };
  const r = await ASSETS.fetch(`https://portal.local/${ruta.split("/public/")[1]}`);

  if (!r.ok) throw new Error(`No existe ${ruta}`);

  return Buffer.from(await r.arrayBuffer());
}

export async function readFile(ruta: string, opciones?: BufferEncoding | { encoding?: BufferEncoding }) {
  const codigo = typeof opciones === "string" ? opciones : opciones?.encoding;

  if (!String(ruta).includes("/public/")) return leerDeVerdad(ruta, opciones);
  const datos = await leerPublico(ruta);

  return codigo ? datos.toString(codigo) : datos;
}
