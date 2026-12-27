// Accesos de una cuenta: sesiones y dispositivos al cambiar la clave, cuerpos de la cola de correo y tope de avisos push.
// Todo en una transacción que se deshace; ningún correo sale. Uso: npx tsx scripts/probar-accesos-abiertos-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

process.env.RESEND_API_KEY = "prueba";
let caido = false;
globalThis.fetch = (async (url: string | URL | Request) => {
  assert.match(String(url), /^https:\/\/api\.resend\.com\/emails$/);
  return caido ? new Response("caído", { status: 500 }) : Response.json({ id: "zz-resend" });
}) as typeof fetch;

const { cerrarAccesosDe } = await import("../src/server/auth/segundo-paso");
const { vaciarColaCorreo } = await import("../src/server/correos/cola");
const { estadoApiCorreos } = await import("../src/server/correos/consultas");
const { recortarSuscripciones } = await import("../src/server/push/suscripciones");
const { MAXIMO_SUSCRIPCIONES_PUSH } = await import("../src/lib/push-servicios");

await enPrueba(async (una) => {
  const { usuario } = await becadoDePrueba(una, "Zz Accesos");
  const otra = await becadoDePrueba(una, "Zz Otra");
  const identidades: string[] = [];
  for (const u of [usuario, otra.usuario]) {
    const id = String((await una("INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'zz-' || gen_random_uuid() || '@prueba.invalid') RETURNING id")).id);
    identidades.push(id);
    await una("INSERT INTO auth.sessions (id, user_id) VALUES (gen_random_uuid(), $1), (gen_random_uuid(), $1)", [id]);
    await una("INSERT INTO dispositivo_confiable (usuario_id, token_hash) VALUES ($1, gen_random_uuid()::text)", [u]);
  }
  const abiertos = async (u: string, id: string) =>
    ({ ...(await una("SELECT (SELECT count(*)::int FROM auth.sessions WHERE user_id = $2) AS sesiones, (SELECT count(*)::int FROM dispositivo_confiable WHERE usuario_id = $1 AND revocado_en IS NULL) AS equipos", [u, id])) });

  await cerrarAccesosDe(usuario, identidades[0]);
  assert.deepEqual(await abiertos(usuario, identidades[0]), { sesiones: 0, equipos: 0 });
  assert.deepEqual(await abiertos(otra.usuario, identidades[1]), { sesiones: 2, equipos: 1 });
  console.log("✓ se cierran las sesiones y los dispositivos de esa cuenta, y solo los suyos");

  // Solo los correos de esta prueba: los pendientes de verdad quedan fuera de su alcance.
  await una("UPDATE correo_cola SET estado = 'fallido' WHERE estado = 'pendiente'");
  await una("DELETE FROM correo_cola WHERE tipo = 'patrocinador'");
  const correo = async (tipo: string, asunto: string) => String((await una("INSERT INTO correo_cola (destinatario, asunto, cuerpo_html, cuerpo_texto, tipo) VALUES ('zz@prueba.invalid', $2, 'cuerpo', 'cuerpo', $1) RETURNING id", [tipo, asunto])).id);
  const codigo = await correo("segundo_paso", "Zz código");
  const carta = await correo("patrocinador", "Zz carta");
  const cuerpo = async (id: string) => ({ ...(await una("SELECT estado, cuerpo_html AS h, cuerpo_texto AS t FROM correo_cola WHERE id = $1", [id])) });

  caido = true;
  await vaciarColaCorreo();
  assert.deepEqual(await cuerpo(codigo), { estado: "pendiente", h: "cuerpo", t: "cuerpo" });
  const estado = JSON.stringify(await estadoApiCorreos());
  assert.ok(estado.includes("Zz carta"));
  assert.equal(estado.includes("Zz código"), false);
  console.log("✓ la pantalla de cartas solo enseña correos a patrocinadores");
  caido = false;
  await vaciarColaCorreo();
  assert.deepEqual(await cuerpo(codigo), { estado: "enviado", h: "", t: null });
  assert.deepEqual(await cuerpo(carta), { estado: "enviado", h: "cuerpo", t: "cuerpo" });
  console.log("✓ el cuerpo de un correo de acceso se vacía al enviarse, no si falla; el de una carta se conserva");

  const total = MAXIMO_SUSCRIPCIONES_PUSH + 2;
  await una("INSERT INTO usuario_push_subscription (usuario_id, endpoint, p256dh, auth, updated_at) SELECT $1::uuid, 'https://fcm.googleapis.com/zz-' || n || '-' || $1::uuid::text, 'x', 'x', now() - n * interval '1 day' FROM generate_series(1, $2::int) n", [usuario, total]);
  await recortarSuscripciones(usuario);
  const push = await una("SELECT count(*) FILTER (WHERE activa)::int AS vivas, bool_and(NOT activa) FILTER (WHERE endpoint LIKE '%zz-' || $2::text || '-%') AS vieja FROM usuario_push_subscription WHERE usuario_id = $1", [usuario, total]);
  assert.deepEqual({ ...push }, { vivas: MAXIMO_SUSCRIPCIONES_PUSH, vieja: true });
  console.log("✓ al pasar del tope de avisos se apagan los equipos más viejos");
});
