// Un examen en borrador no existe para el estudiante; publicado, sí, y con las reglas que puso el docente.
// Con una materia y un estudiante propios, todo dentro de una transacción que se deshace.
// Uso: npx tsx scripts/probar-examen-borrador-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { asignacionesDelEstudiante } = await import("../src/server/estudiantes/aula");
  const { examenParaEstudiante, examenParaDocente } = await import("../src/server/examenes/consultas");
  const { intentoDeVistaPrevia } = await import("../src/lib/examenes");

  const { estudiante } = await becadoDePrueba(una);
  const { id: materia } = await una("INSERT INTO materia_360 (nombre) VALUES ('Zzprueba clase') RETURNING id");
  const { id: periodo } = await una("SELECT id FROM periodo ORDER BY fecha_inicio DESC LIMIT 1");
  await una("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [estudiante, materia, periodo]);
  const { id: examen } = await una(
    "INSERT INTO asignacion (titulo, tipo, materia_360_id, periodo_id) VALUES ('Zzprueba examen', 'examen', $1, $2) RETURNING id", [materia, periodo]);
  const { id: tarea } = await una(
    "INSERT INTO asignacion (titulo, tipo, materia_360_id, periodo_id) VALUES ('Zzprueba tarea', 'tarea', $1, $2) RETURNING id", [materia, periodo]);
  const visibles = async () => (await asignacionesDelEstudiante(estudiante)).map((a) => a.id);

  assert.deepEqual(await visibles(), [tarea], "el borrador no sale; la tarea sí");
  await una(
    `INSERT INTO examen_pregunta (asignacion_id, tipo, enunciado, puntos, datos, clave) VALUES ($1, 'seleccion_unica', '¿?', 1,
       '{"opciones":[{"id":"a","texto":"A"},{"id":"b","texto":"B"}]}', '{"correctas":["b"]}') RETURNING id`, [examen]);
  assert.deepEqual(await visibles(), [tarea], "con preguntas pero sin publicar, tampoco");
  console.log("✓ el estudiante no ve exámenes en borrador");

  await una("INSERT INTO examen_config (asignacion_id, intentos_max, cuenta_intento, presentacion, revision) VALUES ($1, 2, 'ultimo', 'todas', 'nunca') RETURNING asignacion_id", [examen]);
  assert.equal((await visibles()).length, 2, "publicado, sale");
  const visto = await examenParaEstudiante(estudiante, examen);
  assert.deepEqual(
    [visto?.intentosMax, visto?.cuentaIntento, visto?.presentacion, visto?.navegacion, visto?.revision, visto?.puedeEmpezar],
    [2, "ultimo", "todas", "libre", "nunca", true],
  );
  console.log("✓ publicado sale con las reglas del docente");

  // Varias por pantalla y solo hacia adelante: al recargar se vuelve al INICIO de la pantalla, no a la última contestada.
  const { ids } = await una(
    `WITH n AS (INSERT INTO examen_pregunta (asignacion_id, orden, tipo, enunciado, puntos, clave)
       SELECT $1, g, 'verdadero_falso', '¿?', 1, '{"valor":true}' FROM generate_series(1, 4) g RETURNING id)
     SELECT array_agg(id::text) AS ids FROM n`, [examen]) as unknown as { ids: string[] };
  await una("UPDATE examen_config SET navegacion = 'secuencial', presentacion = 'varias', por_pagina = 2 WHERE asignacion_id = $1", [examen]);
  const { id: intento } = await una(
    "INSERT INTO examen_intento (asignacion_id, estudiante_id, numero, orden_preguntas) VALUES ($1, $2, 1, $3::uuid[]) RETURNING id", [examen, estudiante, ids]);
  await una("INSERT INTO examen_respuesta (intento_id, pregunta_id) VALUES ($1, $2)", [intento, ids[3]]);
  const { intentoParaEstudiante } = await import("../src/server/examenes/consultas");
  const abierto = await intentoParaEstudiante(estudiante, intento as unknown as string);
  assert.ok(abierto && !("cerrado" in abierto));
  assert.deepEqual([abierto.presentacion, abierto.porPagina, abierto.posicionMinima], ["varias", 2, 2]);
  console.log("✓ varias por pantalla con «solo hacia adelante» vuelve al inicio de la pantalla");

  const docente = await examenParaDocente(null, examen);
  const vista = intentoDeVistaPrevia(docente!, { navegacion: "libre", presentacion: "varias", porPagina: 2, barajarPreguntas: true, barajarOpciones: true });
  assert.ok(!JSON.stringify(vista).includes("correctas"), "la vista previa no lleva la clave");
  assert.equal(vista.preguntas.find((p) => p.tipo === "seleccion_unica")?.datos.opciones?.length, 2);
  console.log("✓ la vista previa no enseña la respuesta correcta");
});
