import { env } from "cloudflare:workers";

import { leerPublico } from "./archivos";

/**
 * Sustituto de `sharp` para Cloudflare, donde no corre código nativo: la misma cadena de llamadas que usa el portal, hecha
 * con Cloudflare Images. Solo están los métodos que se usan. En Vercel no entra: el cambio lo hace `vite.config.ts`.
 */
type Medidas = { width?: number; height?: number; fit?: "cover" | "inside"; position?: string; withoutEnlargement?: boolean };
type Imagenes = { input: (d: ReadableStream) => { transform: (o: object) => { output: (o: object) => Promise<{ response: () => Response }> } } };

class Imagen {
  private cambios: Record<string, unknown> = {};
  private salida: Record<string, unknown> = { format: "image/png" };

  constructor(private readonly datos: Uint8Array | string) {}

  /** Images ya endereza la foto según su EXIF. */
  rotate() {
    return this;
  }

  resize(a: Medidas | number, b?: number, c?: Medidas) {
    const m: Medidas = typeof a === "number" ? { ...c, width: a, height: b } : a;

    this.cambios = {
      ...(m.width && { width: m.width }),
      ...(m.height && { height: m.height }),
      fit: m.withoutEnlargement ? "scale-down" : m.fit === "inside" ? "contain" : "cover",
      ...(m.position && { gravity: m.position === "center" || m.position === "centre" ? "center" : m.position }),
    };

    return this;
  }

  private formato(format: string, o?: { quality?: number }) {
    this.salida = { format, ...(o?.quality && { quality: o.quality }) };

    return this;
  }
  webp(o?: { quality?: number }) {
    return this.formato("image/webp", o);
  }
  png() {
    return this.formato("image/png");
  }
  jpeg(o?: { quality?: number }) {
    return this.formato("image/jpeg", o);
  }

  async toBuffer(): Promise<Buffer> {
    const imagenes = (env as unknown as { IMAGES: Imagenes }).IMAGES;
    const datos = typeof this.datos === "string" ? await leerPublico(this.datos) : this.datos;
    const hecha = await imagenes.input(new Blob([datos as BlobPart]).stream()).transform(this.cambios).output(this.salida);

    return Buffer.from(await hecha.response().arrayBuffer());
  }
}

export default function sharp(datos: Uint8Array | string) {
  return new Imagen(datos);
}
