// Voz, transcripción y reloj de Cloudflare con respuestas simuladas; la cola, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-cloudflare-servicios-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

const pedidos: { url: string; init: RequestInit }[] = [];
let responder: () => Response = () => new Response("audio", { headers: { "content-type": "audio/mpeg" } });
const fetchReal = globalThis.fetch;

globalThis.fetch = (async (url: string | URL, init: RequestInit = {}) => {
  pedidos.push({ url: String(url), init });

  return responder();
}) as typeof fetch;

await enPrueba(async (una) => {
  const { audioDeElly, eleccionDeVoz, guardarVozEn, proveedorDeVoz, proveedoresDeVoz } = await import("../src/server/ia/voz");
  const { enTransaccion } = await import("../src/lib/db");
  const { VOCES_CLOUDFLARE } = await import("../src/lib/voz");
  const { existsSync } = await import("node:fs");
  const por = (await una("SELECT id FROM usuario LIMIT 1")).id as string;
  const elegir = (idioma: "es" | "en", voz: string) => enTransaccion((c) => guardarVozEn(c, idioma, voz, por));
  const CUENTA = "a".repeat(32);

  await una("DELETE FROM parametro_institucional WHERE clave LIKE 'voz.proveedor' OR clave LIKE 'voz.cloudflare.%'");
  delete process.env.VOZ_PROVEEDOR;
  process.env.ELEVENLABS_API_KEY = "";
  process.env.CLOUDFLARE_AI_GATEWAY_URL = "";
  assert.equal(await proveedorDeVoz(), null, "sin claves habla el navegador");
  process.env.CLOUDFLARE_AI_GATEWAY_URL = `https://gateway.ai.cloudflare.com/v1/${CUENTA}/elly/anthropic`;
  process.env.CLOUDFLARE_AI_GATEWAY_TOKEN = "pase";
  assert.equal(await proveedorDeVoz(), "cloudflare");
  process.env.ELEVENLABS_API_KEY = "clave";
  assert.equal(await proveedorDeVoz(), "elevenlabs", "poner el pase de Claude no cambia la voz por sorpresa");
  process.env.VOZ_PROVEEDOR = "cloudflare";
  assert.equal(await proveedorDeVoz(), "cloudflare");
  assert.deepEqual(proveedoresDeVoz(), ["elevenlabs", "cloudflare"]);

  // Lo elegido en Ajustes de Elly manda sobre las variables, y cada idioma tiene su voz.
  delete process.env.CLOUDFLARE_VOZ_ES;
  delete process.env.CLOUDFLARE_VOZ_EN;
  assert.deepEqual(await eleccionDeVoz(), { proveedor: "cloudflare", es: "celeste", en: "luna" });
  assert.equal(await elegir("es", "elevenlabs"), "elevenlabs");
  assert.equal(await proveedorDeVoz(), "elevenlabs");
  assert.equal(await elegir("es", "selena"), "cloudflare");
  assert.equal(await elegir("en", "cora"), "cloudflare");
  assert.deepEqual(await eleccionDeVoz(), { proveedor: "cloudflare", es: "selena", en: "cora" });
  assert.equal(await elegir("en", "selena"), null, "una voz española no vale para inglés");
  process.env.CLOUDFLARE_AI_GATEWAY_TOKEN = "";
  assert.equal(await proveedorDeVoz(), "elevenlabs", "elegida pero sin clave aquí: sigue la que hay");
  process.env.CLOUDFLARE_AI_GATEWAY_TOKEN = "pase";
  for (const i of ["es", "en"] as const)
    for (const v of [...VOCES_CLOUDFLARE[i].map((x) => x.id), "elevenlabs"]) assert.ok(existsSync(`public/voces/${i}-${v}.mp3`), `falta la muestra ${i}-${v}`);

  assert.ok(await audioDeElly("cloudflare", "Hola", "es", "celeste"));
  const { url, init } = pedidos.at(-1)!;
  const cabeceras = init.headers as Record<string, string>;
  assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${CUENTA}/ai/run/@cf/deepgram/aura-2-es`);
  assert.equal(cabeceras["cf-aig-gateway-id"], "elly");
  assert.equal(cabeceras["cf-aig-collect-log-payload"], "false");
  assert.deepEqual(JSON.parse(String(init.body)), { text: "Hola", speaker: "celeste", encoding: "mp3" });
  await audioDeElly("cloudflare", "Hi", "en", "celeste");
  assert.equal(JSON.parse(String(pedidos.at(-1)!.init.body)).speaker, "luna", "una voz de otro idioma no se manda");
  responder = () => Response.json({ success: false });
  assert.equal(await audioDeElly("cloudflare", "Hola", "es", "celeste"), null, "un JSON no es audio");
  responder = () => new Response("", { status: 429 });
  assert.equal(await audioDeElly("cloudflare", "Hola", "es", "celeste"), null, "sin cupo pasa al navegador");

  // La cola: la tarea de cada minuto toma lo atrasado y deja quieto lo recién encolado.
  const { vaciarAtrasados } = await import("../src/server/correos/cola");
  process.env.RESEND_API_KEY = "prueba";
  await una("UPDATE correo_cola SET estado = 'fallido' WHERE estado = 'pendiente'");
  const meter = async (hace: string, intentos = 0) =>
    (await una("INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, created_at, intentos) VALUES ('zz@prueba.invalid', 'p', 'p', now() - $1::interval, $2) RETURNING id", [hace, intentos])).id;
  const estado = async (id: unknown) => (await una("SELECT estado, intentos FROM correo_cola WHERE id = $1", [id])) as unknown as { estado: string; intentos: number };
  const [nuevo, viejo, reintento, espera] = [await meter("30 seconds"), await meter("10 minutes"), await meter("20 minutes", 1), await meter("10 minutes", 1)];

  responder = () => Response.json({ id: "x" });
  assert.equal((await vaciarAtrasados()).enviados, 2);
  assert.equal((await estado(viejo)).estado, "enviado");
  assert.equal((await estado(reintento)).estado, "enviado");
  assert.deepEqual(await estado(nuevo), { estado: "pendiente", intentos: 0 });
  assert.deepEqual(await estado(espera), { estado: "pendiente", intentos: 1 });
  const caido = await meter("1 day");
  responder = () => new Response("caído", { status: 500 });
  await vaciarAtrasados();
  assert.deepEqual(await estado(caido), { estado: "pendiente", intentos: 1 }, "un fallo gasta un solo intento por vuelta");

  // El reloj.
  const reloj = (await import("../cloudflare/automatizaciones/worker.mjs")).default;
  const env = { PORTAL_URL: "https://portal.invalid", CRON_SECRET: "s" };
  responder = () => Response.json({});
  await reloj.scheduled({ cron: "* * * * *" }, env);
  assert.equal(pedidos.at(-1)!.url, "https://portal.invalid/api/cron/correos?rapido=1");
  assert.equal((pedidos.at(-1)!.init.headers as Record<string, string>).Authorization, "Bearer s");
  await reloj.scheduled({ cron: "0 12 * * *" }, env);
  assert.equal(pedidos.at(-1)!.url, "https://portal.invalid/api/cron/correos");
  responder = () => new Response("", { status: 307 });
  await assert.rejects(reloj.scheduled({ cron: "* * * * *" }, env));

  globalThis.fetch = fetchReal;
  console.log("✓ voz, cola y reloj de Cloudflare; nada guardado ni enviado");
});
