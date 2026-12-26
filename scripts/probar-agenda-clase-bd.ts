// La agenda de una clase del estudiante: sesiones del horario, reuniones de su docente y la clase en vivo.
// En una transacción que se deshace. Uso: npx tsx scripts/probar-agenda-clase-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { agendaDeClase } = await import("../src/server/estudiantes/agenda-clase");
  const { claseDelEstudiante } = await import("../src/server/estudiantes/clases");
  const { diaEnRD } = await import("../src/lib/fechas");
  const HOY = "(now() AT TIME ZONE 'America/Santo_Domingo')::date";
  const id = async (sql: string, v: unknown[] = []) => (await una(`${sql} RETURNING id`, v)).id as string;
  const docente = await id("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Docente', id FROM rol WHERE nombre = 'docente'");
  const [ana, beto] = [await becadoDePrueba(una, "Zzana"), await becadoDePrueba(una, "Zzbeto")];
  const periodo = await id(`INSERT INTO periodo (nombre, tipo, fecha_inicio, fecha_fin, estado) SELECT 'Zz-I', tipo, ${HOY} - 10, ${HOY} + 24, estado FROM periodo WHERE tipo = 'cuatrimestre' LIMIT 1`);
  const materia = await id("INSERT INTO materia_360 (nombre, docente_id, horario, aula) VALUES ('Zz Clase', $1, 'Lunes a viernes 08:00 - 10:00', 'Aula 9')", [docente]);
  for (const e of [ana, beto]) await id("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [e.estudiante, materia, periodo]);
  const clase = async () => (await claseDelEstudiante(ana.estudiante, "g360", materia))!;
  const ver = async (p = ana, cuando?: Date) => agendaDeClase((await claseDelEstudiante(p.estudiante, "g360", materia))!, p.estudiante, p.usuario, cuando);

  assert.deepEqual([(await clase()).horario, (await clase()).aula], ["Lunes a viernes 08:00 - 10:00", "Aula 9"], "el horario de una clase de 360 llega al estudiante");
  // Un lunes dentro del período, a las 9:00 y a las 11:00.
  let lunes = diaEnRD();
  while (new Date(`${lunes}T12:00:00Z`).getUTCDay() !== 1) lunes = new Date(Date.parse(`${lunes}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const durante = (await ver(ana, new Date(`${lunes}T13:00:00Z`))).entradas;
  assert.deepEqual([durante.length, durante[0].dia, durante[0].hora, durante[0].lugar, durante[0].esHoy], [5, lunes, "08:00", "Aula 9", true]);
  assert.notEqual((await ver(ana, new Date(`${lunes}T15:00:00Z`))).entradas[0].dia, lunes, "la que terminó ya no sale");

  // Reunión del docente con Ana: la ve ella y no Beto; una de otra persona, ninguno.
  const reunion = (titulo: string, org: string) => id(`INSERT INTO reunion (titulo, tipo, modalidad, plataforma, fecha, hora_inicio, hora_fin, organizador_usuario_id, estado) VALUES ($1, 'tutoria', 'virtual', 'nativa', ${HOY} + 1, '15:00', '16:00', $2, 'programada')`, [titulo, org]);
  const convocar = (r: string) => una("INSERT INTO reunion_participante (reunion_id, estudiante_id, rol_en_reunion, asistencia) VALUES ($1, $2, 'participante', 'pendiente')", [r, ana.estudiante]);
  await convocar(await reunion("Zz Tutoría", docente));
  await convocar(await reunion("Zz Ajena", beto.usuario));
  const titulos = async (p: typeof ana) => (await ver(p)).entradas.filter((e) => e.tipo === "reunion").map((e) => e.titulo);
  assert.deepEqual(await titulos(ana), ["Zz Tutoría"]);
  assert.deepEqual(await titulos(beto), []);
  assert.equal((await ver()).entradas.find((e) => e.tipo === "reunion")!.sala, null, "mañana todavía no se entra");

  // En vivo: solo para quien está convocado, y aunque hoy no toque clase.
  const viva = await id(`INSERT INTO reunion (titulo, tipo, modalidad, plataforma, fecha, hora_inicio, hora_fin, organizador_usuario_id, estado, clase_origen, clase_id, clase_periodo_id) VALUES ('Zz', 'clase', 'virtual', 'nativa', ${HOY}, '00:00', '23:59', $1, 'en_curso', 'g360', $2, $3)`, [docente, materia, periodo]);
  await convocar(viva);
  const enVivo = await ver();
  assert.deepEqual([enVivo.enVivo, enVivo.entradas[0].sala, enVivo.entradas[0].enVivo], [viva, viva, true]);
  assert.equal((await ver(beto)).enVivo, null);

  await una("UPDATE inscripcion_360 SET estado = 'aprobada' WHERE materia_id = $1", [materia]);
  assert.equal((await ver()).entradas.length, 0, "una clase cerrada no tiene agenda");
  console.log("✓ la agenda de la clase enseña sesiones, reuniones del docente y la clase en vivo; nada guardado");
});
