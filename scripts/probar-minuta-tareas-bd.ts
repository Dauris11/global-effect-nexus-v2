// De la minuta a tareas: leer la sección, proponer, crear una sola vez, pedir a coordinación y deshacer. En una
// transacción que se deshace. Uso: npx tsx scripts/probar-minuta-tareas-bd.ts
import assert from "node:assert/strict";

import { fechaDeMinuta, personaDeLinea, tareasDeMinuta } from "../src/lib/minuta-tareas";
import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

const leidas = tareasDeMinuta("Resumen\nHablamos.\n\nAcuerdos\n- No es tarea\n\nTareas:\n- Comprar sillas (las azules) (responsable: Ana Pérez; fecha: 15/01/2027)\n\n2. Llamar al liceo (fecha: 2027-02-30)\n• comprar SILLAS (las azules)\n- Enviar carta\nNotas\n- Tampoco");
assert.deepEqual(leidas.map((l) => [l.que, l.quien, l.fecha]), [["Comprar sillas (las azules)", "Ana Pérez", "2027-01-15"], ["Llamar al liceo", null, null], ["Enviar carta", null, null]]);
assert.deepEqual(tareasDeMinuta("1. Se completó el ciclo.\n2. Se acordó la fecha."), []);
assert.equal(fechaDeMinuta("30/02/2027"), null);
const gente = [{ nombre: "Ana Pérez" }, { nombre: "Ana Ruiz" }, { nombre: "Luis Gómez" }];
assert.deepEqual([personaDeLinea("ana", gente), personaDeLinea("Ana Perez", gente)?.nombre, personaDeLinea("Luis", gente)?.nombre], [null, "Ana Pérez", "Luis Gómez"]);
console.log("✓ se lee solo la sección de tareas; nombres dudosos y fechas imposibles quedan vacíos");

await enPrueba(async (una) => {
  delete process.env.RESEND_API_KEY;
  const { minutaEnTexto } = await import("../src/server/reuniones/minuta-elly");
  const { crearTareasDeMinuta, prepararTareasDeMinuta, resolverTareasDeMinuta, tareasDeLaMinuta } = await import("../src/server/reuniones/tareas-minuta");
  const { buscarHerramienta } = await import("../src/server/ia/herramientas");
  const { propuestasDeElly } = await import("../src/server/ia/propuestas");
  const { tareasDeElly } = await import("../src/server/ia/trabajo-solo");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { claveDia } = await import("../src/lib/fechas");

  const ids = async (sql: string, v: unknown[] = []) => (await una(`${sql} RETURNING id`, v)).id as string;
  const n = async (sql: string, v: unknown[] = []) => (await una(`SELECT count(*)::int AS n ${sql}`, v)).n as number;
  const cuenta = (rol: string, nombre: string) => ids("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $2, id FROM rol WHERE nombre = $1", [rol, nombre]);
  const [admin, ana, chofer] = [await cuenta("admin", "Zzadmin Uno"), await cuenta("docente", "Zzana Pérez"), await cuenta("chofer", "Zzcarlos Díaz")];
  const alumno = await becadoDePrueba(una, "Zzalumno Prueba");
  const yo = async (u: string) => (await usuarioSesionDe(u))!;
  const reunion = async (quien: string) => {
    const r = await ids("INSERT INTO reunion (titulo, tipo, modalidad, fecha, hora_inicio, hora_fin, organizador_usuario_id, estado) VALUES ('Zz reunión', 'coordinacion', 'virtual', '2026-12-20', '10:00', '11:00', $1, 'realizada')", [quien]);
    for (const u of [ana, chofer, alumno.usuario]) await una("INSERT INTO reunion_participante (reunion_id, usuario_id, rol_en_reunion, asistencia) VALUES ($1, $2, 'participante', 'asistio')", [r, u]);
    return r;
  };
  const guardar = (r: string, m: string) => una("UPDATE reunion SET conclusiones_o_minuta = $2 WHERE id = $1", [r, m]);
  const propuestas = async (u: string) => (await propuestasDeElly(await yo(u), "es")).filter((p) => p.tipo === "tarea");
  const tareas = (r: string) => n("FROM tarea WHERE metadata->>'reunion' = $1", [r]);

  const texto = minutaEnTexto({
    resumen: "Zz", temas: [], acuerdos: ["Seguir"],
    tareas: [{ que: "Comprar\nsillas", quien: "Zzana", fecha: "2099-01-15" }, { que: "Lavar la guagua", quien: "Zzcarlos Díaz", fecha: "2026-12-21" }, { que: "Traer papeles", quien: "Zzalumno Prueba", fecha: "" }],
  }, "es")!;
  const r = await reunion(admin);
  await guardar(r, texto);
  assert.equal(await prepararTareasDeMinuta(await yo(admin), r), 3);
  await prepararTareasDeMinuta(await yo(admin), r);
  const dos = await propuestas(admin);
  assert.equal(dos.length, 2, "al estudiante no se le encarga nada");
  assert.ok(dos.some((p) => p.titulo === "Crear una tarea para Zzana Pérez: «Comprar sillas»" && p.detalle.includes("2099")), JSON.stringify(dos));
  assert.ok(dos.some((p) => p.detalle.includes("Sin fecha límite")), "una fecha pasada no se propone");
  assert.equal(await tareas(r), 0, "nada se crea sin aprobar");
  console.log("✓ guardar deja propuestas una sola vez, con responsable y fecha");

  const { argumentos } = (await una("SELECT argumentos FROM ai_accion WHERE herramienta = 'crear_tarea_reunion' AND usuario_id = $1 AND argumentos->>'persona_id' = $2", [admin, ana])) as unknown as { argumentos: Record<string, unknown> };
  const h = buscarHerramienta("crear_tarea_reunion")!;
  const hecha = await h.ejecutar(await yo(admin), argumentos, { agente: "prueba" });
  assert.ok(hecha.ok, hecha.texto);
  assert.equal((await h.ejecutar(await yo(admin), argumentos, { agente: "prueba" })).ok, false);
  const linea = (await tareasDeLaMinuta(r, admin)).tareas[0];
  assert.equal((await crearTareasDeMinuta(await yo(admin), r, [{ clave: linea.clave, personaId: ana, fecha: null }])).length, 0);
  assert.deepEqual([await tareas(r), linea.creada?.persona, linea.creada?.fecha, (await propuestas(admin)).length], [1, "Zzana Pérez", "2099-01-15", 1]);
  assert.equal(await n("FROM notificacion WHERE usuario_id = $1 AND tipo = 'tarea'", [ana]), 1);
  assert.equal(await n("FROM evento WHERE tarea_id = $1", [hecha.entidad!.id]), 1);
  await tareasDeElly(claveDia(), [ana, admin]);
  assert.equal((await una("SELECT estado FROM tarea WHERE id = $1", [hecha.entidad!.id])).estado, "por_hacer", "el turno de la mañana no la cierra");
  console.log("✓ se crea una vez, avisa, va al calendario y el turno de la mañana la respeta");

  await guardar(r, texto.replace("Lavar la guagua", "Lavar la guagua grande"));
  assert.equal((await propuestas(admin)).length, 0, "la minuta cambió: lo propuesto ya no vale");
  await prepararTareasDeMinuta(await yo(admin), r);
  assert.ok((await propuestas(admin))[0].titulo.includes("grande"));
  assert.equal(await crearTareasDeMinuta(await yo(admin), r, [{ clave: "inventada", personaId: ana, fecha: null }, { clave: "traer papeles", personaId: alumno.usuario, fecha: null }]).then((x) => x.length), 0);
  assert.ok(await h.deshacer!(await yo(admin), { entidad_tipo: "tarea", entidad_id: hecha.entidad!.id, deshacer: null }));
  assert.equal(await tareas(r), 0);
  console.log("✓ cambiar la minuta renueva las propuestas, no se cuelan líneas ni personas ajenas, y se deshace");

  const suya = await reunion(ana);
  await guardar(suya, texto);
  const docente = await yo(ana);
  await prepararTareasDeMinuta(docente, suya);
  assert.equal((await propuestas(ana)).length, 0);
  const entradas = [{ clave: "lavar la guagua", personaId: chofer, fecha: "2099-02-01" }];
  assert.equal(await resolverTareasDeMinuta(docente, suya, entradas), 1);
  assert.equal(await resolverTareasDeMinuta(docente, suya, entradas), 0, "pedirla dos veces no la repite");
  const pedida = await una("SELECT usuario_id, argumentos FROM ai_accion WHERE argumentos->>'reunion_id' = $1 AND estado = 'propuesta'", [suya]) as unknown as { usuario_id: string; argumentos: Record<string, unknown> };
  assert.ok((await propuestas(pedida.usuario_id)).some((p) => p.detalle.includes("Lo pide Zzana Pérez")));
  assert.deepEqual([await tareas(suya), (await tareasDeLaMinuta(suya, ana)).tareas[1].pedida], [0, true]);
  assert.ok((await h.ejecutar(await yo(pedida.usuario_id), pedida.argumentos, { agente: "prueba" })).ok);
  assert.equal((await tareasDeLaMinuta(suya, ana)).tareas[1].creada?.persona, "Zzcarlos Díaz");
  console.log("✓ quien no puede crear tareas las pide y coordinación las aprueba");
});
