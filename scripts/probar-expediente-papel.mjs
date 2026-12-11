// Regla del expediente en papel: lo leído solo rellena lo vacío, nunca pisa lo escrito.
// Uso: npx tsx --test scripts/probar-expediente-papel.mjs
import { test } from "node:test";
import assert from "node:assert/strict";

import { completarVacios } from "../src/lib/expediente-papel.ts";

const leido = {
  valores: { nombre: "Ana Papel", cedula: "402-0000000-1", telefono: "809-555-0101", alergias: null, habitaciones: 2 },
  fecha_nacimiento: "2007-03-14",
  familiares: { madre: { nombre: "Rosa", edad: 41, telefono: null, profesion: "costurera" } },
  confianza: 80,
  leidos: 7,
};

test("no pisa lo que ya tiene el expediente", () => {
  const actual = { nombre: "Ana Lucía Real", cedula: "", telefono: null, alergias: "polen", habitaciones: null, fecha_nacimiento: null, familiares: { madre: { nombre: "Rosa María", edad: null, telefono: "829", profesion: null } } };
  const { valores, rellenados } = completarVacios(actual, leido);

  assert.equal(valores.nombre, "Ana Lucía Real");
  assert.equal(valores.alergias, "polen");
  assert.equal(valores.cedula, "402-0000000-1");
  assert.equal(valores.telefono, "809-555-0101");
  assert.equal(valores.habitaciones, 2);
  assert.equal(valores.fecha_nacimiento, "2007-03-14");
  assert.deepEqual(valores.familiares.madre, { nombre: "Rosa María", edad: 41, telefono: "829", profesion: "costurera" });
  assert.deepEqual(rellenados.sort(), ["cedula", "fecha_nacimiento", "habitaciones", "madre_edad", "madre_profesion", "telefono"]);
  // El original no se toca: «Cancelar» vuelve a él.
  assert.equal(actual.cedula, "");
});

test("en un expediente vacío rellena todo lo leído", () => {
  const { rellenados } = completarVacios({}, leido);

  // 4 datos + la fecha + 3 de la madre (el teléfono venía vacío).
  assert.equal(rellenados.length, 8);
});
