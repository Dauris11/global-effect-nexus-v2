// Prueba del horario de Habitudes contra la base: crear un bloque (y que un solape se rechace),
// que un período sin clases apague el bloque esperado ese día, y que la distancia al liceo la
// calcule el servidor (en el liceo → true; lejos → false; liceo sin ubicación → null).
// Crea un profesor y dos liceos TEMPORALES y los borra al final.
// Uso: npx tsx scripts/probar-habitudes-horario-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultar, consultarUna, pool } = await import("../src/lib/db");
const { bloquesDelDia } = await import("../src/server/habitudes/horario");
const { guardarBloqueEnBase, registrarClaseEnBase } = await import("../src/server/habitudes/horario-nucleo");
const { estadoDeBloque, RADIO_EN_LICEO_M } = await import("../src/lib/habitudes-horario");

// Un lunes y un martes fijos: la prueba no depende del día en que se corra.
const LUNES = "2026-12-07";
const MARTES = "2026-12-08";
// Liceo de prueba en el centro de La Vega (dentro de los límites de la provincia).
const LICEO = { lat: 19.2221, lng: -70.5296 };

const rol = await consultarUna<{ id: string }>(`SELECT id FROM rol WHERE nombre = 'habitudes'`);
assert.ok(rol, "no existe el rol habitudes");
const profesor = await consultarUna<{ id: string }>(
  `INSERT INTO usuario (nombre, email, rol_id, activo) VALUES ('Zzprueba Horario Habitudes', 'zzprueba.horario@ejemplo.invalid', $1, true) RETURNING id`,
  [rol.id],
);
assert.ok(profesor);
const liceo = await consultarUna<{ id: string }>(
  `INSERT INTO habitudes_liceo (nombre, latitud, longitud) VALUES ('Zzprueba Liceo Ubicado', $1, $2) RETURNING id`,
  [LICEO.lat, LICEO.lng],
);
const liceoSinPunto = await consultarUna<{ id: string }>(
  `INSERT INTO habitudes_liceo (nombre) VALUES ('Zzprueba Liceo Sin Ubicación') RETURNING id`,
);
assert.ok(liceo && liceoSinPunto);

let fallo: unknown = null;

try {
  const base = { id: null, profesorId: profesor.id, creadoPor: profesor.id };
  const lunes = await guardarBloqueEnBase({ ...base, liceoId: liceo.id, dia: 1, inicio: "08:00", fin: "10:00" });
  assert.ok(lunes.ok, "se crea el bloque del lunes");
  const solapado = await guardarBloqueEnBase({ ...base, liceoId: liceoSinPunto.id, dia: 1, inicio: "09:30", fin: "11:00" });
  assert.deepEqual(solapado, { ok: false, codigo: "solapado" });
  const tarde = await guardarBloqueEnBase({ ...base, liceoId: liceoSinPunto.id, dia: 1, inicio: "14:00", fin: "16:00" });
  assert.ok(tarde.ok, "un bloque que no se cruza sí entra");
  console.log("✓ crear bloque y rechazar el que se solapa");

  let delLunes = await bloquesDelDia({ fecha: LUNES, profesorId: profesor.id });
  assert.equal(delLunes.length, 2);
  assert.equal(delLunes[0].hora_inicio, "08:00");
  assert.equal(estadoDeBloque(delLunes[0], "07:00"), "proxima");
  assert.equal(estadoDeBloque(delLunes[0], "08:30"), "sin_marcar");
  assert.equal((await bloquesDelDia({ fecha: MARTES, profesorId: profesor.id })).length, 0, "el martes no tiene clases");
  console.log("✓ el día trae solo los bloques de su día de la semana");

  // Período sin clases propio que cubre el lunes: el bloque sigue listado pero «no le toca».
  await consultarUna(
    `INSERT INTO habitudes_periodo_sin_clases (profesor_id, desde, hasta, motivo) VALUES ($1, $2, $2, 'Feriado de prueba')`,
    [profesor.id, LUNES],
  );
  delLunes = await bloquesDelDia({ fecha: LUNES, profesorId: profesor.id });
  assert.ok(delLunes.every((b) => b.sin_clases && b.motivo_sin_clases === "Feriado de prueba"));
  assert.equal(estadoDeBloque(delLunes[0], "08:30"), "sin_clases");
  const bloqueado = await registrarClaseEnBase({
    profesorId: profesor.id,
    horarioId: lunes.ok ? lunes.id : "",
    posicion: LICEO,
    fotos: ["habitudes/prueba/1.jpg"],
    estudiantes: 20,
    tema: null,
    observaciones: null,
    momento: { fecha: LUNES, hora: "08:30" },
  });
  assert.deepEqual(bloqueado, { ok: false, codigo: "sin_clases" });
  await consultarUna(`DELETE FROM habitudes_periodo_sin_clases WHERE profesor_id = $1`, [profesor.id]);
  console.log("✓ un período sin clases apaga el bloque y no deja marcarlo");

  assert.ok(lunes.ok && tarde.ok);
  const marca = (horarioId: string, posicion: { lat: number; lng: number } | null, hora = "08:30", fecha = LUNES) =>
    registrarClaseEnBase({
      profesorId: profesor.id,
      horarioId,
      posicion,
      fotos: ["habitudes/prueba/1.jpg"],
      estudiantes: 25,
      tema: null,
      observaciones: null,
      momento: { fecha, hora },
    });

  assert.deepEqual(await marca(lunes.id, LICEO, "07:00"), { ok: false, codigo: "temprano" });
  assert.deepEqual(await marca(lunes.id, LICEO, "08:30", MARTES), { ok: false, codigo: "otro_dia" });

  // ~1,1 km al norte: fuera del radio.
  const lejos = await marca(lunes.id, { lat: LICEO.lat + 0.01, lng: LICEO.lng });
  assert.ok(lejos.ok && lejos.en_liceo === false && (lejos.distancia_m ?? 0) > RADIO_EN_LICEO_M, "lejos → fuera del liceo");
  // Segunda marca del mismo bloque, ya dentro (~50 m): misma fila, gana la mejor ubicación.
  const cerca = await marca(lunes.id, { lat: LICEO.lat + 0.00045, lng: LICEO.lng });
  assert.ok(cerca.ok && lejos.ok);
  assert.equal(cerca.id, lejos.id, "la segunda marca no crea otra fila");
  assert.equal(cerca.en_liceo, true);
  assert.ok((cerca.distancia_m ?? 999) < 100);
  const fila = await consultarUna<{ n: number }>(`SELECT cardinality(fotos_urls) AS n FROM habitudes_visita_evidencia WHERE id = $1`, [cerca.id]);
  assert.equal(fila?.n, 2, "las fotos se acumulan");
  console.log("✓ distancia del servidor: lejos → fuera, cerca → en el liceo, una fila por clase");

  const sinPunto = await marca(tarde.id, LICEO, "14:10");
  assert.ok(sinPunto.ok && sinPunto.en_liceo === null && sinPunto.distancia_m === null);
  delLunes = await bloquesDelDia({ fecha: LUNES, profesorId: profesor.id });
  assert.equal(estadoDeBloque(delLunes[0], "09:00"), "en_liceo");
  assert.equal(estadoDeBloque(delLunes[1], "15:00"), "marcada_sin_ubicacion");
  console.log("✓ liceo sin ubicación → no se afirma que estaba fuera");

  const otro = await consultarUna<{ id: string }>(`SELECT id FROM usuario WHERE id <> $1 LIMIT 1`, [profesor.id]);
  const ajena = await registrarClaseEnBase({
    profesorId: otro!.id,
    horarioId: lunes.id,
    posicion: LICEO,
    fotos: ["x.jpg"],
    estudiantes: 1,
    tema: null,
    observaciones: null,
    momento: { fecha: LUNES, hora: "08:30" },
  });
  assert.deepEqual(ajena, { ok: false, codigo: "ajeno" });
  console.log("✓ nadie marca la clase de otro profesor");
} catch (error) {
  fallo = error;
} finally {
  await consultar(`DELETE FROM habitudes_visita_evidencia WHERE facilitador_id = $1`, [profesor.id]);
  await consultar(`DELETE FROM habitudes_horario WHERE profesor_id = $1`, [profesor.id]);
  await consultar(`DELETE FROM habitudes_liceo WHERE id = ANY($1::uuid[])`, [[liceo.id, liceoSinPunto.id]]);
  await consultar(`DELETE FROM usuario WHERE id = $1`, [profesor.id]);
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("Todo bien.");
