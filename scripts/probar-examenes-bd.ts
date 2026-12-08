// Prueba del motor de exámenes contra la base, todo dentro de UNA transacción que se deshace al final:
// la base es compartida y aquí se crean un examen, preguntas, intentos y una entrega de prueba.
// Uso: npx tsx scripts/probar-examenes-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { pool } = await import("../src/lib/db");
const { cerrarIntento, cerrarVencidos, recalificarExamen, trasCalificarAMano } = await import("../src/server/examenes/motor");

const cliente = await pool.connect();
let fallo: unknown = null;

try {
  await cliente.query("BEGIN");

  const { rows: [base] } = await cliente.query<{ materia_id: string; periodo_id: string; estudiante_id: string; docente: string }>(
    `SELECT i.materia_id, i.periodo_id, i.estudiante_id, (SELECT id FROM usuario ORDER BY created_at LIMIT 1) AS docente
       FROM inscripcion_360 i WHERE i.estado IN ('prematriculada', 'cursando') LIMIT 1`,
  );
  assert.ok(base, "hace falta una inscripción de 360 para probar");

  const { rows: [a] } = await cliente.query<{ id: string }>(
    `INSERT INTO asignacion (titulo, tipo, materia_360_id, periodo_id, puntaje_maximo, creada_por_id)
     VALUES ('Zzprueba examen', 'examen', $1, $2, 100, $3) RETURNING id`,
    [base.materia_id, base.periodo_id, base.docente],
  );
  await cliente.query(`INSERT INTO examen_config (asignacion_id, intentos_max, cuenta_intento) VALUES ($1, 2, 'mejor')`, [a.id]);

  const pregunta = async (tipo: string, puntos: number, datos: object, clave: object) =>
    (await cliente.query<{ id: string }>(
      `INSERT INTO examen_pregunta (asignacion_id, tipo, enunciado, puntos, datos, clave) VALUES ($1, $2, '¿?', $3, $4, $5) RETURNING id`,
      [a.id, tipo, puntos, datos, clave],
    )).rows[0].id;
  const vf = await pregunta("verdadero_falso", 2, {}, { valor: true });
  const mult = await pregunta("seleccion_multiple", 4, { opciones: [{ id: "a", texto: "A" }, { id: "b", texto: "B" }, { id: "c", texto: "C" }] }, { correctas: ["a", "c"] });
  const arch = await pregunta("archivo", 4, {}, {});

  const intento = async (numero: number) =>
    (await cliente.query<{ id: string }>(
      `INSERT INTO examen_intento (asignacion_id, estudiante_id, numero, orden_preguntas) VALUES ($1, $2, $3, $4::uuid[]) RETURNING id`,
      [a.id, base.estudiante_id, numero, [vf, mult, arch]],
    )).rows[0].id;
  const responder = (i: string, p: string, r: object | null, archivo: string | null = null) =>
    cliente.query(`INSERT INTO examen_respuesta (intento_id, pregunta_id, respuesta, archivo_url) VALUES ($1, $2, $3, $4)`, [i, p, r, archivo]);
  const entrega = async () =>
    (await cliente.query<{ estado: string; calificacion: string | null }>(
      `SELECT estado, calificacion FROM entrega_estudiante WHERE asignacion_id = $1 AND estudiante_id = $2`,
      [a.id, base.estudiante_id],
    )).rows[0];
  const leerIntento = async (id: string) =>
    (await cliente.query<{ estado: string; puntos: string; pendientes: number }>(`SELECT estado, puntos, pendientes FROM examen_intento WHERE id = $1`, [id])).rows[0];

  // Intento 1: V/F bien, múltiple a medias y el archivo en blanco → 0 sin esperar al docente.
  const i1 = await intento(1);
  await responder(i1, vf, { valor: true });
  await responder(i1, mult, { elegidas: ["a"] });
  assert.equal(await cerrarIntento(cliente, i1), true);
  assert.equal(await cerrarIntento(cliente, i1), false, "cerrar dos veces no hace nada");
  let fila = await leerIntento(i1);
  assert.deepEqual([fila.estado, Number(fila.puntos), fila.pendientes], ["calificado", 4, 0]);
  let e = await entrega();
  assert.deepEqual([e.estado, Number(e.calificacion)], ["calificado", 40]);
  console.log("✓ intento automático: 4/10 → 40/100 y entrega calificada");

  // Intento 2: con archivo → espera al docente; la nota oficial queda en blanco mientras tanto.
  const i2 = await intento(2);
  await responder(i2, vf, { valor: true });
  await responder(i2, mult, { elegidas: ["a", "c"] });
  await responder(i2, arch, null, "examenes/prueba.pdf");
  await cerrarIntento(cliente, i2);
  fila = await leerIntento(i2);
  assert.deepEqual([fila.estado, fila.pendientes], ["entregado", 1]);
  e = await entrega();
  assert.deepEqual([e.estado, e.calificacion], ["entregado", null]);
  console.log("✓ con pregunta a mano: nota parcial fuera del promedio y en «por calificar»");

  await cliente.query(
    `UPDATE examen_respuesta SET puntos = 3, correcta = false, revisada_por_id = $3 WHERE intento_id = $1 AND pregunta_id = $2`,
    [i2, arch, base.docente],
  );
  await trasCalificarAMano(cliente, i2, "nota final");
  const { rows: [aviso] } = await cliente.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM notificacion WHERE mensaje = 'nota final' AND enlace LIKE '%' || $1`, [i2]);
  assert.ok(aviso.n <= 1, "a lo sumo un aviso de nota final");
  fila = await leerIntento(i2);
  assert.deepEqual([fila.estado, Number(fila.puntos)], ["calificado", 9]);
  e = await entrega();
  assert.deepEqual([e.estado, Number(e.calificacion)], ["calificado", 90]);
  console.log("✓ tras la nota a mano cuenta el mejor intento: 9/10 → 90");

  // Corregir la clave recalifica lo automático y NO pisa lo puesto a mano.
  await cliente.query(`UPDATE examen_pregunta SET clave = '{"valor": false}' WHERE id = $1`, [vf]);
  await recalificarExamen(cliente, a.id);
  assert.equal(Number((await leerIntento(i2)).puntos), 7);
  const aMano = (await cliente.query<{ puntos: string }>(`SELECT puntos FROM examen_respuesta WHERE intento_id = $1 AND pregunta_id = $2`, [i2, arch])).rows[0];
  assert.equal(Number(aMano.puntos), 3);
  assert.equal(Number((await entrega()).calificacion), 70);
  console.log("✓ corregir la clave recalifica sin tocar la nota a mano");

  await cliente.query(`UPDATE examen_config SET cuenta_intento = 'ultimo' WHERE asignacion_id = $1`, [a.id]);
  await recalificarExamen(cliente, a.id);
  assert.equal(Number((await entrega()).calificacion), 70);

  // Un intento vencido se cierra solo al leer.
  await cliente.query(`UPDATE examen_config SET intentos_max = 3 WHERE asignacion_id = $1`, [a.id]);
  const i3 = await intento(3);
  await cliente.query(`UPDATE examen_intento SET vence_en = now() - interval '5 minutes' WHERE id = $1`, [i3]);
  await cerrarVencidos(cliente, { estudianteId: base.estudiante_id });
  fila = await leerIntento(i3);
  assert.equal(fila.estado, "calificado");
  assert.equal(Number((await entrega()).calificacion), 0, "con «el último», cuenta el intento vencido en blanco");
  console.log("✓ intento vencido se cierra solo y «el último» lo toma");

  // Dos intentos abiertos a la vez no caben.
  await intento(4);
  await cliente.query("SAVEPOINT doble");
  await assert.rejects(intento(5), /uq_examen_intento_en_curso/);
  await cliente.query("ROLLBACK TO SAVEPOINT doble");
  console.log("✓ un solo intento abierto por estudiante");

  // 0189: respuesta escrita, presentación y plantillas.
  const escrita = await pregunta("respuesta_escrita", 5, {}, { modelo: "x" });
  assert.ok(escrita, "la base acepta respuesta_escrita");
  await cliente.query(`UPDATE examen_config SET navegacion = 'libre', presentacion = 'todas' WHERE asignacion_id = $1`, [a.id]);
  await cliente.query("SAVEPOINT combinacion");
  await assert.rejects(
    cliente.query(`UPDATE examen_config SET navegacion = 'secuencial' WHERE asignacion_id = $1`, [a.id]),
    /examen_config_presentacion_check/,
  );
  await cliente.query("ROLLBACK TO SAVEPOINT combinacion");
  console.log("✓ respuesta escrita y «todas en una página» (no con «solo hacia adelante»)");

  const { preguntasDePlantilla } = await import("../src/lib/examenes");
  const { rows: [pl] } = await cliente.query<{ id: string; preguntas: unknown }>(
    `INSERT INTO examen_plantilla (usuario_id, titulo, config, preguntas)
     SELECT $1, 'Zzprueba plantilla', '{}'::jsonb,
            jsonb_agg(jsonb_build_object('tipo', q.tipo, 'enunciado', q.enunciado, 'puntos', q.puntos::float8,
                                         'datos', q.datos, 'clave', q.clave, 'explicacion', q.explicacion) ORDER BY q.orden)
       FROM examen_pregunta q WHERE q.asignacion_id = $2
     RETURNING id, preguntas`,
    [base.docente, a.id],
  );
  assert.equal(preguntasDePlantilla(pl.preguntas).length, 4, "la copia trae las 4 preguntas válidas");
  await cliente.query("SAVEPOINT vacia");
  await assert.rejects(
    cliente.query(`INSERT INTO examen_plantilla (usuario_id, titulo, preguntas) VALUES ($1, 'x', '[]'::jsonb)`, [base.docente]),
    /check/,
  );
  await cliente.query("ROLLBACK TO SAVEPOINT vacia");
  await cliente.query(`DELETE FROM examen_plantilla WHERE id = $1`, [pl.id]);
  console.log("✓ plantilla: copia de las preguntas, nunca vacía");
} catch (error) {
  fallo = error;
} finally {
  await cliente.query("ROLLBACK").catch(() => {});
  cliente.release();
  await pool.end();
}

if (fallo) {
  console.error("✗", fallo);
  process.exit(1);
}
console.log("\n✓ motor de exámenes en orden (todo deshecho)");
