// Prueba del historial de notas contra la base: una clase de 360 en curso con tareas calificadas
// (nota de cada tarea, suma y final propuesta), el historial unido del estudiante (carrera + 360 en
// el mismo período) y la hoja del período de Académico. Crea un estudiante, una materia de 360 y sus
// tareas TEMPORALES sobre un período que ya existe (no se crea uno: la base es compartida y se vería
// en Períodos) y lo borra todo al final.
// Uso: npx tsx scripts/probar-historial-notas-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultar, consultarUna, pool } = await import("../src/lib/db");
const { etiquetaPeriodo } = await import("../src/lib/gradua");
const { unirHistorial } = await import("../src/lib/historial-academico");
const { materiasEnCursoConTareas } = await import("../src/server/estudiantes/calificaciones");
const { historial360DelEstudiante } = await import("../src/server/estudiantes/historial-360");
const { notasDelEstudiante } = await import("../src/server/estudiantes/portal");
const { recordNativoDelEstudiante } = await import("../src/server/universidades/consultas");
const { calificacionesDelPeriodo, historialDePeriodos } = await import("../src/server/academico/historial-periodos");

const periodo = await consultarUna<{ id: string; nombre: string }>(
  `SELECT id, nombre FROM periodo WHERE nombre ~ '^\\d{4}-I{1,3}$' ORDER BY fecha_inicio DESC LIMIT 1`,
);
assert.ok(periodo, "no hay ningún período con nombre «AAAA-I»");
const [anio, romano] = periodo.nombre.split("-");
const ronda = romano.length;

const uni = await consultarUna<{ id: string; letra: string }>(
  `SELECT id, (SELECT k FROM jsonb_object_keys(puntos_por_letra) k ORDER BY (puntos_por_letra ->> k)::numeric DESC LIMIT 1) AS letra
     FROM universidad WHERE puntos_por_letra IS NOT NULL AND puntos_por_letra <> '{}'::jsonb LIMIT 1`,
);
assert.ok(uni, "no hay universidades con reglas de letras");

const est = await consultarUna<{ id: string }>(
  `INSERT INTO estudiante (nombre, matricula, universidad_id) VALUES ('Zzprueba Historial Notas', '9999-0031', $1) RETURNING id`,
  [uni.id],
);
assert.ok(est);
const materia = await consultarUna<{ id: string }>(
  `INSERT INTO materia_360 (nombre, codigo) VALUES ('Zzprueba Liderazgo', 'ZZPRUEBA-HN') RETURNING id`,
);
assert.ok(materia);

let fallo: unknown = null;

try {
  await consultarUna(
    `INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')`,
    [est.id, materia.id, periodo.id],
  );

  // Dos tareas calificadas (18/20 con peso 1 y 40/50 con peso 2) y una sin calificar que aún no vence.
  const tarea = async (titulo: string, maximo: number, peso: number, nota: number | null) => {
    const a = await consultarUna<{ id: string }>(
      `INSERT INTO asignacion (materia_360_id, periodo_id, titulo, tipo, puntaje_maximo, peso, fecha_vencimiento)
       VALUES ($1, $2, $3, 'tarea', $4, $5, now() + interval '30 days') RETURNING id`,
      [materia.id, periodo.id, titulo, maximo, peso],
    );
    if (nota !== null) {
      await consultarUna(
        `INSERT INTO entrega_estudiante (asignacion_id, estudiante_id, estado, calificacion) VALUES ($1, $2, 'calificado', $3)`,
        [a!.id, est.id, nota],
      );
    }
  };
  await tarea("Zz ensayo", 20, 1, 18);
  await tarea("Zz proyecto", 50, 2, 40);
  await tarea("Zz pendiente", 100, 1, null);

  // Una materia de la carrera en el MISMO período, para que el historial junte los dos programas.
  await consultarUna(
    `INSERT INTO resultado_materia (estudiante_id, codigo, nombre, creditos, anio, ronda, letra, fuente)
     VALUES ($1, 'ZZP101', 'Zzprueba Cálculo', 3, $2, $3, $4, 'manual')`,
    [est.id, Number(anio), ronda, uni.letra],
  );

  // 1) Este período: nota de cada tarea, suma y final propuesta.
  const enCurso = await materiasEnCursoConTareas(est.id);
  const clase = enCurso.find((m) => m.clase.id === materia.id);
  assert.ok(clase, "la clase de 360 no sale entre las materias en curso");
  assert.equal(clase.tareas.length, 3);
  assert.equal(clase.calificadas, 2);
  assert.equal(clase.suma, 58);
  assert.equal(clase.sumaMaxima, 70);
  // (18/20·100·1 + 40/50·100·2) / 3 = (90 + 160) / 3 = 83.33; la que no vence no cuenta.
  assert.equal(clase.propuesta, 83.33);
  assert.equal(clase.notaDocente, null);

  // Una nota puesta por el docente manda sobre la propuesta.
  await consultarUna(`UPDATE inscripcion_360 SET nota = 91 WHERE estudiante_id = $1`, [est.id]);
  const conNota = (await materiasEnCursoConTareas(est.id)).find((m) => m.clase.id === materia.id);
  assert.equal(conNota?.notaDocente, 91);

  // Mientras se cursa, esa nota es provisional y el historial no la cuenta; al decidirla, sí.
  const provisional = unirHistorial({
    record: null,
    legado: [],
    historial360: await historial360DelEstudiante(est.id),
  });
  assert.equal(provisional.flatMap((p) => p.materias).find((m) => m.origen === "g360")?.nota, null);
  await consultarUna(`UPDATE inscripcion_360 SET estado = 'aprobada' WHERE estudiante_id = $1`, [est.id]);

  // 2) Historial unido del estudiante: el período junta la carrera y 360.
  const [record, legado, h360] = await Promise.all([
    recordNativoDelEstudiante(est.id),
    notasDelEstudiante(est.id),
    historial360DelEstudiante(est.id),
  ]);
  const historial = unirHistorial({ record, legado, historial360: h360 });
  const delPeriodo = historial.find((p) => p.clave === etiquetaPeriodo(Number(anio), ronda));
  assert.ok(delPeriodo, `el historial no tiene ${periodo.nombre}`);
  assert.deepEqual(new Set(delPeriodo.materias.map((m) => m.origen)), new Set(["universidad", "g360"]));
  assert.equal(delPeriodo.materias.find((m) => m.origen === "universidad")?.estado, "aprobada");
  assert.equal(delPeriodo.materias.find((m) => m.origen === "g360")?.nota, 91);

  // 3) Académico › Períodos: el período sale en el historial y el estudiante en su hoja.
  const periodos = await historialDePeriodos();
  const fila = periodos.find((p) => p.clave === periodo.nombre);
  assert.ok(fila && fila.estudiantesUniversidad >= 1 && fila.estudiantes360 >= 1);
  const hoja = await calificacionesDelPeriodo(periodo.nombre);
  const suyo = hoja?.find((e) => e.id === est.id);
  assert.ok(suyo, "el estudiante no sale en la hoja del período");
  assert.equal(suyo.materias.length, 2);
  assert.ok(suyo.indice !== null && suyo.indice > 0, "falta el índice del período");
  assert.equal(await calificacionesDelPeriodo(""), null);

  console.log(`OK · historial de notas (${periodo.nombre}): tareas, suma, final, historial unido y hoja del período`);
} catch (error) {
  fallo = error;
} finally {
  // El estudiante se lleva inscripción, entregas y resultados (CASCADE); la materia de 360 es RESTRICT.
  await consultar(`DELETE FROM estudiante WHERE id = $1`, [est.id]);
  await consultar(`DELETE FROM asignacion WHERE materia_360_id = $1`, [materia.id]);
  await consultar(`DELETE FROM materia_360 WHERE id = $1`, [materia.id]);
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}
