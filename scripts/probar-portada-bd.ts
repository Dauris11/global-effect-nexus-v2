// Anuncios y fondo de la portada: tipos por bytes, enlaces y reglas de la base. Se deshace todo.
// Uso: npx tsx scripts/probar-portada-bd.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { enlaceValido, medioPorBytes } from "../src/lib/landing";
import { enPrueba } from "./base-en-transaccion";

const tipoDe = (ruta: string) => medioPorBytes(readFileSync(`public/media/landing/${ruta}`).subarray(0, 16))?.mime;

assert.deepEqual(["hero-desktop.mp4", "hero-desktop.webm", "hero-mobile.jpg"].map(tipoDe), ["video/mp4", "video/webm", "image/jpeg"]);
assert.equal(medioPorBytes(new TextEncoder().encode("<svg onload=x>  ")), null);
assert.equal(medioPorBytes(new TextEncoder().encode("\0\0\0\x14ftypqt  \0\0\0\0")), null, "un .mov no sirve");
assert.deepEqual(["/login", "https://a.org", "//a.org", "/\\a.org", "javascript:x", "http://a.org"].map(enlaceValido), [true, true, false, false, false, false]);

await enPrueba(async (una) => {
  const falla = async (sql: string) => {
    await una("SAVEPOINT intento");
    await assert.rejects(una(sql), /check constraint/);
    await una("ROLLBACK TO SAVEPOINT intento");
  };

  await falla("INSERT INTO landing_slide (titulo, mostrar_texto) VALUES ('Zz', false)");
  await falla("INSERT INTO landing_slide (titulo, medio_ruta) VALUES ('Zz', 'a.jpg')");
  await falla("UPDATE landing_fondo SET video_ruta = 'a.mp4', foto_ruta = NULL");
  const { fondoDePortada, anunciosParaAdmin } = await import("../src/server/landing/consultas");

  await una("INSERT INTO landing_fondo (id, tipo, foto_ruta) VALUES (true, 'foto', 'f.jpg') ON CONFLICT (id) DO UPDATE SET tipo = EXCLUDED.tipo, foto_ruta = EXCLUDED.foto_ruta, video_ruta = NULL");
  const fondo = await fondoDePortada();
  assert.deepEqual([fondo.tipo, fondo.video, fondo.foto?.endsWith("/public/portada/f.jpg")], ["foto", null, true]);

  await una("INSERT INTO landing_slide (titulo, medio_ruta, medio_tipo, mostrar_texto, activo) VALUES ('Zzafiche', 'a.jpg', 'imagen', false, false)");
  const afiche = (await anunciosParaAdmin()).find((a) => a.titulo === "Zzafiche");
  assert.deepEqual([afiche?.medio?.tipo, afiche?.mostrarTexto, afiche?.activo], ["imagen", false, false]);
});
if (!process.exitCode) console.log("✓ Portada: archivos por sus bytes, enlaces seguros, afiche y fondo");
