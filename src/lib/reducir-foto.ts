/**
 * Reducción de fotos en el navegador antes de subirlas (solo cliente: usa `canvas`).
 *
 * Una foto de celular pesa 4–8 MB y una acción de servidor admite unos 11 MB por envío: con
 * tres fotos la evidencia fallaba. Se reduce a 1600 px y JPEG al 80 % (unos 300 KB), que sobra
 * para evidencia. Si el navegador no puede, se sube la original.
 */

/** Tope del envío completo; por encima, la acción de servidor rechaza el cuerpo. */
export const LIMITE_BYTES_ENVIO = 11 * 1024 * 1024;
const LADO_MAXIMO = 1600;

/** `lado` y `calidad` se suben donde hay que leer texto impreso (OCR del récord del liceo: 2000 px y 0,85). */
export async function reducirFoto(
  archivo: File,
  { lado = LADO_MAXIMO, calidad = 0.8 }: { lado?: number; calidad?: number } = {},
): Promise<File> {
  try {
    const mapa = await createImageBitmap(archivo);
    const escala = Math.min(1, lado / Math.max(mapa.width, mapa.height));
    const lienzo = document.createElement("canvas");

    lienzo.width = Math.round(mapa.width * escala);
    lienzo.height = Math.round(mapa.height * escala);
    lienzo.getContext("2d")?.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", calidad));

    return blob && blob.size < archivo.size
      ? new File([blob], archivo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
      : archivo;
  } catch {
    return archivo;
  }
}
