// Con `IA_PROVEEDOR=anthropic`, ninguna petición (tampoco leer un PDF o una foto) puede ir a otro proveedor aunque
// sus claves existan y Claude falle. Sin red: `fetch` se sustituye y solo se anota a qué servidor se llamó.
// Uso: npx tsx scripts/probar-solo-claude.ts
import assert from "node:assert/strict";

for (const c of ["ANTHROPIC", "GEMINI", "GROQ", "OPENAI"]) process.env[`${c}_API_KEY`] = "clave-falsa";
process.env.GROQ_MODEL_VISION = "modelo-falso";

const llamados = new Set<string>();
globalThis.fetch = async (entrada) => {
  llamados.add(new URL(entrada instanceof Request ? entrada.url : String(entrada)).hostname);
  return new Response('{"type":"error","error":{"type":"authentication_error","message":"falsa"}}', {
    status: 401,
    headers: { "content-type": "application/json" },
  });
};

async function main() {
  const { cadenaIA, llamarModelo } = await import("../src/lib/modelo-ia");
  const pedir = async (requiere?: "pdf" | "imagen") => {
    llamados.clear();
    await llamarModelo({
      model: "", max_tokens: 100, system: "", messages: [{ role: "user", content: "hola" }], requiere,
    } as unknown as Parameters<typeof llamarModelo>[0]).catch(() => {});
    return [...llamados];
  };

  process.env.IA_PROVEEDOR = "anthropic";
  assert.deepEqual(cadenaIA(), ["anthropic"]);
  for (const r of [undefined, "pdf", "imagen"] as const) assert.deepEqual(await pedir(r), ["api.anthropic.com"], `con ${r ?? "texto"}`);
  console.log("✓ solo Claude: texto, PDF e imagen no salen a otro proveedor");

  const { construirPeticionAnthropic, modeloAnthropic } = await import("../src/lib/anthropic-cliente");
  const cuerpo = (model: string) => construirPeticionAnthropic({ model, max_tokens: 100, system: "", messages: [] } as never);
  delete process.env.ANTHROPIC_MODEL;
  assert.equal(modeloAnthropic(), "claude-haiku-5-5");
  assert.ok(!("fallbacks" in cuerpo("claude-haiku-5-5")) && "fallbacks" in cuerpo("claude-opus-5-5"));
  console.log("✓ Haiku por defecto, sin pedirle el relevo de Anthropic que no admite");

  process.env.IA_PROVEEDOR = "groq";
  assert.ok((await pedir("pdf")).length > 0 && !llamados.has("api.anthropic.com"));
  console.log("✓ en desarrollo sigue el relevo entre los gratuitos, sin gastar en Claude");
}

void main();
