// «Reunirse ahora» y los correos de una reunión: llama a las acciones reales con una sesión prestada, en una transacción
// que se deshace y sin despacho (`after` no hace nada): nada llega a Resend ni a un teléfono.
// Uso: npx tsx scripts/probar-reuniones-avisos-bd.ts
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

import { createTranslator } from "next-intl";

import en from "../messages/en.json";
import es from "../messages/es.json";
import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

const DOBLES: Record<string, string> = {
  "next/server": "export const after = () => {};",
  "next/cache": "export const revalidatePath = () => {};",
  "next/headers": "export const headers = async () => new Headers(); export const cookies = async () => ({ get: () => undefined });",
  "next-intl/server": "export const getTranslations = async (o) => globalThis.__traductor(o); export const getLocale = async () => 'es';",
  "@/lib/auth": "export const requerirUsuario = async () => globalThis.__sesion; export const usuarioVerificado = requerirUsuario;",
};
registerHooks({
  resolve: (nombre, contexto, seguir) =>
    DOBLES[nombre] || nombre.endsWith("/lib/auth")
      ? { url: `data:text/javascript,${encodeURIComponent(DOBLES[nombre] ?? DOBLES["@/lib/auth"])}`, format: "module", shortCircuit: true }
      : seguir(nombre, contexto),
});
Object.assign(globalThis, {
  __traductor: ({ locale, namespace }: { locale: "es" | "en"; namespace: "avisosReunion" }) =>
    createTranslator({ locale, namespace, messages: locale === "en" ? (en as unknown as typeof es) : es, onError: (e) => { throw e; } }),
});

await enPrueba(async (una) => {
  delete process.env.RESEND_API_KEY;
  const acciones = await import("../src/server/reuniones/acciones");
  const { cerrarSalasOlvidadas } = await import("../src/server/reuniones/caducidad");
  const { reunionPorEnlace } = await import("../src/server/reuniones/invitados");
  const texto = (f: unknown) => f as Record<string, string>;
  const persona = async (rol: string, idioma = "es") =>
    String((await una("INSERT INTO usuario (email, nombre, rol_id, idioma) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id, $2 FROM rol WHERE nombre = $1 RETURNING id", [rol, idioma])).id);
  const entrar = (id: string, rol: string) => Object.assign(globalThis, { __sesion: { id, realId: id, rol, rolReal: rol, nombre: `Zz ${rol}` } });
  const correoDe = async (usuario: string) =>
    texto(await una("SELECT c.asunto, c.cuerpo_texto AS cuerpo FROM correo_cola c JOIN notificacion n ON n.id = c.notificacion_id WHERE n.usuario_id = $1 LIMIT 1", [usuario]));

  const [admin, docente, ingles] = [await persona("admin"), await persona("docente"), await persona("docente", "en")];
  const conCuenta = await becadoDePrueba(una, "Zz Concuenta");
  const sinCuenta = await becadoDePrueba(una, "Zz Sincuenta", false);
  await una("UPDATE estudiante SET email = 'zz-sincuenta@prueba.invalid' WHERE id = $1", [sinCuenta.estudiante]);

  // 1. Reunirse ahora
  entrar(conCuenta.usuario, "chofer");
  assert.equal((await acciones.reunirseAhoraAction()).error, "no_permitido");
  entrar(admin, "admin");
  const ahora = await acciones.reunirseAhoraAction();
  assert.ok(ahora.reunionId, JSON.stringify(ahora));
  const r = texto(await una("SELECT titulo, estado, plataforma, (fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date AND hora_fin > hora_inicio)::text AS bien, (SELECT count(*) FROM reunion_participante WHERE reunion_id = r.id)::text AS n FROM reunion r WHERE id = $1", [ahora.reunionId]));
  assert.deepEqual(r, { titulo: "Reunión de Zz admin", estado: "en_curso", plataforma: "nativa", bien: "true", n: "1" });
  const conTitulo = await acciones.reunirseAhoraAction("  Zz Presupuesto  ");
  assert.equal(texto(await una("SELECT titulo FROM reunion WHERE id = $1", [conTitulo.reunionId])).titulo, "Zz Presupuesto");
  console.log("✓ reunirse ahora abre la sala en curso, hoy, con quien la abre dentro; sin permiso no");

  // 2. Agendar: correo a cada convocado, con y sin cuenta
  const datos = (extra: Record<string, string> = {}) => {
    const f = new FormData();
    const base = {
      titulo: "Zz Prueba <b>", tipo: "general", modalidad: "virtual", plataforma: "nativa", fecha: "2027-03-01", hora_inicio: "10:00", hora_fin: "11:00", agenda: "Punto uno\nPunto dos",
      participantes: JSON.stringify([{ id: docente, tipo: "personal" }, { id: ingles, tipo: "personal" }, { id: conCuenta.estudiante, tipo: "estudiante" }, { id: sinCuenta.estudiante, tipo: "estudiante" }]),
      ...extra,
    };
    for (const [k, v] of Object.entries(base)) f.set(k, v);
    return f;
  };
  const agendada = await acciones.agendarReunionAction({}, datos());
  assert.ok(agendada.reunionId, JSON.stringify(agendada));
  for (const [quien, id] of [["docente", docente], ["estudiante con cuenta", conCuenta.usuario]]) {
    const c = await correoDe(id);
    assert.match(c.asunto, /^\[Reunión\] Te convocaron a: Zz Prueba/);
    for (const parte of ["Zz admin te convocó", "01 de marzo, 2027, de 10:00 a 11:00", "Sala del portal", "Punto dos", `/calendario/reuniones/sala/${agendada.reunionId}`]) assert.ok(c.cuerpo.includes(parte), `${quien}: falta «${parte}» en\n${c.cuerpo}`);
  }
  const ci = await correoDe(ingles);
  assert.ok(ci.asunto.includes("You're invited to") && ci.cuerpo.includes("Dominican Republic time") && ci.cuerpo.includes("/en/calendario/reuniones/sala/"), ci.cuerpo);
  const cs = texto(await una("SELECT asunto, cuerpo_texto AS cuerpo, cuerpo_html AS html FROM correo_cola WHERE destinatario = 'zz-sincuenta@prueba.invalid'"));
  const token = /__APP_URL__\/reunion\/([\w-]+)/.exec(cs?.cuerpo ?? "")?.[1];
  assert.ok(token && !cs.html.includes("Zz Prueba <b>"), JSON.stringify(cs));
  assert.equal((await reunionPorEnlace(token))?.id, agendada.reunionId);
  assert.equal(await una("SELECT 1 FROM notificacion WHERE usuario_id = $1", [admin]), undefined, "quien agenda no se avisa a sí mismo");
  console.log("✓ agendar manda correo a personal y estudiantes, cada uno en su idioma; sin cuenta, con enlace de invitado que abre\n\n" + cs.cuerpo + "\n");

  // 3. Serie: un solo correo. 4. Cancelar: también avisa.
  const antes = texto(await una("SELECT count(*)::text AS n FROM correo_cola"));
  assert.ok((await acciones.agendarReunionAction({}, datos({ repeticion: "semanal", repetir_hasta: "2027-03-31" }))).reunionId);
  assert.equal(Number(texto(await una("SELECT count(*)::text AS n FROM correo_cola")).n) - Number(antes.n), 4, "cuatro convocados, cuatro correos");
  const f = new FormData();
  f.set("reunion_id", agendada.reunionId);
  f.set("motivo", "Zz lluvia");
  assert.ok((await acciones.cancelarReunionAction({}, f)).exito);
  assert.equal(texto(await una("SELECT count(*)::text AS n FROM correo_cola WHERE asunto LIKE '%Reunión cancelada: Zz%' AND cuerpo_texto LIKE '%Zz lluvia%'")).n, "3");
  assert.equal(texto(await una("SELECT count(*)::text AS n FROM correo_cola WHERE asunto LIKE '%Meeting cancelled: Zz%'")).n, "1");
  console.log("✓ una serie manda un correo por persona y cancelar avisa a todos");

  // 5. La que nadie terminó se cierra al día siguiente, salvo que siga alguien dentro.
  const estado = async () => texto(await una("SELECT estado FROM reunion WHERE id = $1", [ahora.reunionId])).estado;
  await una("UPDATE reunion SET fecha = fecha - 1 WHERE id = $1", [ahora.reunionId]);
  await una("INSERT INTO reunion_entrada (reunion_id, usuario_id, sesion, ultimo_latido) VALUES ($1, $2, gen_random_uuid()::text, now())", [ahora.reunionId, admin]);
  await cerrarSalasOlvidadas();
  assert.equal(await estado(), "en_curso");
  await una("UPDATE reunion_entrada SET ultimo_latido = now() - interval '5 minutes' WHERE reunion_id = $1", [ahora.reunionId]);
  await cerrarSalasOlvidadas();
  assert.equal(await estado(), "realizada");
  console.log("✓ una sala olvidada se cierra; con gente dentro, no");
});
