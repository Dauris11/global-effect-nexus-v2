// Iconos de la app de escritorio a partir del globo de la Fundación: blanco sobre turquesa. El logo original, de línea fina
// sobre blanco, no se distinguía en la barra de tareas (16 a 32 px). Uso: node scripts/iconos-escritorio.mjs
import { writeFileSync } from "node:fs";

import sharp from "sharp";

const MARCA = "#177a99";
const globo = async (lado, grosor) => {
  const { data, info } = await sharp("public/icon-512.png").flatten({ background: "#fff" }).greyscale().negate().normalise().raw().toBuffer({ resolveWithObject: true });
  // La tinta del dibujo pasa a ser la transparencia; el desenfoque con ganancia engrosa el trazo.
  const mascara = await sharp(data, { raw: info }).trim({ background: "#000", threshold: 20 }).resize(lado, lado, { fit: "contain", background: "#000" }).blur(grosor).linear(3.2, 0).toColourspace("b-w").raw().toBuffer();
  return sharp({ create: { width: lado, height: lado, channels: 3, background: "#fff" } }).joinChannel(mascara, { raw: { width: lado, height: lado, channels: 1 } }).png().toBuffer();
};

/** `margen`: macOS deja aire alrededor de la baldosa; Windows la quiere a sangre. */
async function icono(destino, lado, margen, radio) {
  const b = lado - margen * 2;
  const baldosa = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}"><rect x="${margen}" y="${margen}" width="${b}" height="${b}" rx="${radio}" fill="${MARCA}"/></svg>`);
  const dibujo = Math.round(b * 0.8);
  await sharp(baldosa).composite([{ input: await globo(dibujo, lado / 256), gravity: "centre" }]).png().toFile(destino);
}

await icono("desktop/recursos/icon.png", 512, 0, 96);
await icono("desktop/recursos/icon-mac.png", 1024, 100, 185);

// `.ico` con cada tamaño ya dibujado: Windows usa 16, 24, 32 y 48 en la barra, el menú y el escritorio.
const tamanos = [16, 24, 32, 48, 64, 128, 256];
const pngs = await Promise.all(tamanos.map((t) => sharp("desktop/recursos/icon.png").resize(t).png().toBuffer()));
const cabecera = Buffer.alloc(6 + 16 * pngs.length);
cabecera.writeUInt16LE(1, 2);
cabecera.writeUInt16LE(pngs.length, 4);
let desde = cabecera.length;
pngs.forEach((png, i) => {
  const o = 6 + 16 * i;
  cabecera[o] = cabecera[o + 1] = tamanos[i] % 256;
  cabecera.writeUInt16LE(1, o + 4);
  cabecera.writeUInt16LE(32, o + 6);
  cabecera.writeUInt32LE(png.length, o + 8);
  cabecera.writeUInt32LE(desde, o + 12);
  desde += png.length;
});
writeFileSync("desktop/recursos/icono.ico", Buffer.concat([cabecera, ...pngs]));

// El globo en grande, blanco sobre transparente, para el acceso de la app (`marco-app.tsx`).
await sharp(await globo(1100, 2)).webp({ quality: 80 }).toFile("public/media/globo-app.webp");
