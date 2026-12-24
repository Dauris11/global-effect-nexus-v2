// Muestras de cada voz de Elly, en `public/voces`, con la frase de `messages/*.json`: así se oyen y se comparan en cualquier sitio,
// sin gastar en cada toque ni depender de que ese servidor tenga las claves.
// Uso: npx tsx scripts/generar-muestras-voz.ts   (vuelve a pedirlas todas: unos 2,000 caracteres de la cuota diaria de Cloudflare)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { config } from "dotenv";

import { pronunciarParaVoz, VOCES_CLOUDFLARE } from "../src/lib/voz";

config({ path: ".env.local", quiet: true });
const { audioDeElly } = await import("../src/server/ia/voz");

mkdirSync("public/voces", { recursive: true });
let fallos = 0;

for (const idioma of ["es", "en"] as const) {
  const frase = pronunciarParaVoz(JSON.parse(readFileSync(`messages/${idioma}.json`, "utf8")).servicios.voces.frase, idioma);

  await Promise.all(
    [...VOCES_CLOUDFLARE[idioma].map((v) => v.id), "elevenlabs"].map(async (voz) => {
      const audio = await audioDeElly(voz === "elevenlabs" ? "elevenlabs" : "cloudflare", frase, idioma, voz);

      if (!audio) return void (fallos++, console.log(`✗ ${idioma} ${voz}`));
      const datos = Buffer.from(await audio.arrayBuffer());

      writeFileSync(`public/voces/${idioma}-${voz}.mp3`, datos);
      console.log(`✓ ${idioma} ${voz} · ${Math.round(datos.length / 1024)} KB`);
    }),
  );
}
if (fallos) process.exit(1);
