import sharp from "sharp";

/**
 * Una foto de persona lista para la cubeta pública: se vuelve a dibujar en JPEG. Así no sale con los datos que le pone el
 * teléfono (entre ellos, dónde se tomó) y un archivo que no sea imagen se rechaza, diga lo que diga su nombre.
 */
export async function fotoLimpia(foto: File, lado: number): Promise<File | null> {
  try {
    const limpia = await sharp(Buffer.from(await foto.arrayBuffer()), { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(lado, lado, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer();

    return new File([new Uint8Array(limpia)], "foto.jpg", { type: "image/jpeg" });
  } catch {
    return null;
  }
}
