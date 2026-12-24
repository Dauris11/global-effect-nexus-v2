/**
 * Guarda el pase de Cloudflare que se COPIE (portapapeles) en `.env.local` y en Vercel, sin mostrarlo.
 * Uso (Mac): correr `node scripts/guardar-pase-cloudflare.mjs` y, mientras espera, copiar el pase en Cloudflare.
 * Antes de guardarlo pide una frase corta a la voz de Cloudflare (cuota gratis): un pase mal copiado no llega a ningún sitio.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { parseEnv } from "node:util";

// Primero se corre y después se copia: al copiar este comando se perdía el pase que ya estaba en el portapapeles.
const copiado = () => execFileSync("pbpaste", { encoding: "utf8" }).trim();
const esPase = (v) => /^[\w-]{30,200}$/.test(v);
const fin = Date.now() + 100_000;
const texto = readFileSync(".env.local", "utf8");
// Si ya está en esta Mac, solo falta Vercel: no hay que volver a copiarlo (Cloudflare lo muestra una sola vez).
let pase = parseEnv(texto).CLOUDFLARE_AI_GATEWAY_TOKEN || copiado();

if (!esPase(pase)) console.log("Esperando: toca el botón de copiar del pase en Cloudflare (hay 100 segundos)…");
while (!esPase(pase)) {
  if (Date.now() > fin) throw new Error("No se copió ningún pase. Corre el comando otra vez y copia el pase después.");
  await new Promise((r) => setTimeout(r, 500));
  pase = copiado();
}

const url = parseEnv(texto).CLOUDFLARE_AI_GATEWAY_URL ?? "";
const partes = url.match(/\/v1\/([a-f0-9]{32})\/([\w-]+)/i);

if (!partes) throw new Error("Falta CLOUDFLARE_AI_GATEWAY_URL en .env.local.");

const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${partes[1]}/ai/run/@cf/deepgram/aura-2-es`, {
  method: "POST",
  headers: { Authorization: `Bearer ${pase}`, "Content-Type": "application/json", "cf-aig-gateway-id": partes[2], "cf-aig-collect-log-payload": "false" },
  body: JSON.stringify({ text: "Hola", speaker: "celeste", encoding: "mp3" }),
});

console.log(`Voz de Cloudflare: ${r.status} ${r.headers.get("content-type") ?? ""}`);
if (r.status === 401 || r.status === 403) throw new Error("Cloudflare no aceptó el pase. No se guardó nada.");

writeFileSync(".env.local", texto.replace(/^CLOUDFLARE_AI_GATEWAY_TOKEN=.*$/m, () => `CLOUDFLARE_AI_GATEWAY_TOKEN="${pase}"`));
console.log("✓ Guardado en esta Mac");

for (const [nombre, valor] of [["CLOUDFLARE_AI_GATEWAY_URL", url], ["CLOUDFLARE_AI_GATEWAY_TOKEN", pase]]) {
  try {
    // La cuenta personal: la sesión por defecto de Vercel en esta Mac es de la empresa.
    execFileSync("vercel", ["env", "add", nombre, "production,preview", "--force", "--yes", "--global-config", `${homedir()}/.vercel-dauris11`], { input: valor, stdio: ["pipe", "ignore", "pipe"], timeout: 60_000 });
    console.log(`✓ Vercel: ${nombre}`);
  } catch (error) {
    // Solo el final del error, y nunca con el pase dentro.
    console.log(`✗ Vercel: ${nombre}: ${String(error.stderr ?? "").replaceAll(pase, "…").trim().split("\n").at(-1)}`);
  }
}
execFileSync("pbcopy", { input: "" });
console.log("✓ Portapapeles vacío");
