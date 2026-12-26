// El turno diario de Elly propone, no repite, no manda correo y se cae solo si algo cambió. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-turno-elly-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { laborableTras } = await import("../src/server/ia/preparar");
  const { turnoDeElly } = await import("../src/server/ia/turno-diario");
  const { propuestasDeElly } = await import("../src/server/ia/propuestas");
  const { buscarHerramienta } = await import("../src/server/ia/herramientas");
  const { recordarRequisito, sinRequisito } = await import("../src/server/bienestar/recordar-requisitos");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { diaEnRD } = await import("../src/lib/fechas");
  const { calcularHash } = await import("../src/server/ia/cadena");

  assert.equal(laborableTras("2026-12-25", 1), "2026-12-28", "el viernes salta al lunes");
  assert.equal(laborableTras("2026-12-28", 5), "2027-01-04");

  // `hoy` en un día laborable, para que la prueba valga también en fin de semana.
  const real = diaEnRD();
  const hoy = [0, 6].includes(new Date(`${real}T12:00:00Z`).getUTCDay()) ? laborableTras(real, 1) : real;
  const cuenta = async (rol: string) => (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Prueba', id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id as string;
  const [admin, chofer] = [await cuenta("admin"), await cuenta("chofer")];
  const tareas: string[] = [];

  for (let i = 0; i < 8; i++) {
    const id = (await una("INSERT INTO tarea (titulo, estado, prioridad, fecha_limite) VALUES ($1, 'por_hacer', 'media', (now() AT TIME ZONE 'America/Santo_Domingo')::date - 2) RETURNING id", [`Zz ${i}`])).id as string;
    await una("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [id, i === 7 ? chofer : admin]);
    tareas.push(id);
  }

  const correosAntes = (await una("SELECT count(*)::int AS n FROM correo_cola")).n;
  const correr = (dia = hoy) => turnoDeElly({ hoy: dia, soloA: [admin, chofer] });
  const nuestras = async (u: string, estado = "propuesta") => (await una("SELECT count(*)::int AS n FROM ai_accion WHERE usuario_id = $1 AND herramienta = 'reprogramar_tarea' AND estado = $2", [u, estado])).n as number;

  assert.equal((await turnoDeElly({ hoy: "2026-12-27", soloA: [admin] })).personas, 0, "el domingo descansa");
  assert.equal((await correr()).avisos, 2, "un aviso por persona");
  assert.equal(await nuestras(admin), 6, "con tope");
  assert.equal(await nuestras(chofer), 0, "sin permiso no se le propone");
  assert.equal((await una("SELECT max(n)::int AS n FROM (SELECT count(*) AS n FROM ai_accion WHERE usuario_id = $1 AND herramienta = 'reprogramar_tarea' GROUP BY argumentos->>'nueva_fecha') x", [admin])).n, 2, "repartidas por días");
  assert.equal((await correr()).avisos, 0, "dos veces el mismo día no avisa");
  assert.equal(await nuestras(admin), 6, "ni duplica");

  const sesion = (await usuarioSesionDe(admin))!;
  const lista = (await propuestasDeElly(sesion, "es")).filter((p) => p.tipo === "tarea");
  assert.equal(lista.length, 6);
  assert.match(lista[0].titulo, /^Mover «Zz \d» al /);
  assert.match((await propuestasDeElly((await usuarioSesionDe(chofer))!, "es"))[0].titulo, /^Pedir a coordinación mover «Zz 7»/, "quien no coordina la pide");

  // Una persona dice que no: no vuelve al día siguiente. Otra tarea la mueve alguien: la propuesta deja de valer.
  const fila = (n: number) => una("SELECT id, argumentos FROM ai_accion WHERE usuario_id = $1 AND herramienta = 'reprogramar_tarea' AND estado = 'propuesta' ORDER BY id OFFSET $2 LIMIT 1", [admin, n]) as unknown as Promise<{ id: string; argumentos: Record<string, string> }>;
  const [no, movida] = [await fila(0), await fila(1)];
  await una("UPDATE ai_accion SET estado = 'rechazada', aprobador_id = $2 WHERE id = $1", [no.id, admin]);
  await una("UPDATE tarea SET fecha_limite = fecha_limite + 30 WHERE id = $1", [movida.argumentos.tarea_id]);
  assert.equal((await propuestasDeElly(sesion, "es")).filter((p) => p.tipo === "tarea").length, 4, "la movida y la rechazada salen de la lista");
  const vieja = await buscarHerramienta("reprogramar_tarea")!.ejecutar(sesion, movida.argumentos, { agente: "prueba" });
  assert.equal(vieja.ok, false, "y aprobarla tarde no pisa la fecha nueva");

  await correr(laborableTras(hoy, 1));
  assert.equal((await una("SELECT count(*)::int AS n FROM ai_accion WHERE usuario_id = $1 AND argumentos->>'tarea_id' = $2", [admin, no.argumentos.tarea_id])).n, 1, "la rechazada no vuelve");
  assert.equal((await una("SELECT estado FROM ai_accion WHERE id = $1", [movida.id])).estado, "rechazada", "la vieja se cierra sola");

  // Mensaje a becados: a cada uno una sola vez, y sin correo.
  const { usuario } = await becadoDePrueba(una, "Zz Becado");
  const mes = "2026-11";
  assert.ok((await sinRequisito("servicio", mes)).some((p) => p.usuario_id === usuario));
  assert.ok((await recordarRequisito("servicio", mes)) >= 1);
  assert.equal(await recordarRequisito("servicio", mes), 0, "la segunda vez no le llega a nadie");
  assert.equal((await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1", [usuario])).n, 1);
  assert.equal((await una("SELECT count(*)::int AS n FROM correo_cola")).n, correosAntes, "ni un correo");

  const ultima = (await una("SELECT id, usuario_id, agente_clave, herramienta, argumentos, created_at, hash_previo, hash FROM ai_accion WHERE usuario_id = $1 AND hash IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1", [admin])) as unknown as { id: string; usuario_id: string; agente_clave: string; herramienta: string; argumentos: unknown; created_at: Date; hash_previo: string; hash: string };
  assert.equal(calcularHash(ultima.hash_previo, { id: ultima.id, usuarioId: ultima.usuario_id, agente: ultima.agente_clave, herramienta: ultima.herramienta, argumentos: ultima.argumentos, creadaEn: ultima.created_at.toISOString() }), ultima.hash, "la cadena sigue entera");
  console.log("✓ el turno de Elly propone con permiso, no repite, no manda correo y respeta lo que cambió; nada guardado");
});
