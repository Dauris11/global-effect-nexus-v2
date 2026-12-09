// Crea la voz de Elly en ElevenLabs (clonación instantánea) con las muestras de
// docs/referencia/voz-elly/muestras-clon/ e imprime su id para ELEVENLABS_VOZ_ID.
// Uso: node --env-file=.env.local scripts/voz/clonar-voz-elly.mjs
//
// Las muestras son voz SINTÉTICA (VoxCPM2, diseñada con palabras): no es la voz de
// ninguna persona real, así que no hace falta el consentimiento de nadie para clonarla.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const clave = process.env.ELEVENLABS_API_KEY?.trim();

if (!clave) {
  console.error("Falta ELEVENLABS_API_KEY en .env.local");
  process.exit(1);
}

const carpeta = "docs/referencia/voz-elly/muestras-clon";
const archivos = (await readdir(carpeta)).filter((f) => f.endsWith(".mp3")).sort();
const formulario = new FormData();

formulario.set("name", "Elly AI · Portal GlobalEffect");
formulario.set("description", "Asistente del Portal GlobalEffect: voz serena y conversacional, español latino e inglés.");
formulario.set("labels", JSON.stringify({ idioma: "es-419, en", uso: "asistente" }));
// Las muestras ya son limpias: quitar ruido les borraría matices de la voz.
formulario.set("remove_background_noise", "false");

for (const archivo of archivos) {
  formulario.append("files", new Blob([await readFile(join(carpeta, archivo))], { type: "audio/mpeg" }), archivo);
}

const respuesta = await fetch("https://api.elevenlabs.io/v1/voices/add", {
  method: "POST",
  headers: { "xi-api-key": clave },
  body: formulario,
});
const datos = await respuesta.json().catch(() => ({}));

if (!respuesta.ok) {
  console.error(`ElevenLabs respondió ${respuesta.status}:`, JSON.stringify(datos?.detail ?? datos));
  process.exit(1);
}

console.log(`Voz creada con ${archivos.length} muestras. Pon en .env.local y en Vercel:`);
console.log(`ELEVENLABS_VOZ_ID="${datos.voice_id}"`);
