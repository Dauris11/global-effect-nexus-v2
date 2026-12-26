// Prueba del comedor contra la base: lista, quitarse, lista de espera y aprobación con cupo.
// Usa nombres temporales en la fecha de HOY y los borra al final. Fuerza la fase del día para no
// depender de la hora a la que se corra.
// Uso: npx tsx scripts/probar-comida-espera-bd.ts
import assert from "node:assert/strict";

import { config } from "dotenv";

config({ path: ".env.local" });

const { consultar, consultarUna, pool } = await import("../src/lib/db");
const { inscribirEnBase, retirarPorIdEnBase, revisarEsperaEnBase } = await import("../src/server/comida/nucleo");
const { resumenDelComedor } = await import("../src/server/comida/consultas");

const revisor = await consultarUna<{ id: string }>(`SELECT id FROM usuario ORDER BY created_at LIMIT 1`);
assert.ok(revisor);

const A = "Zzprueba Comida Ana";
const B = "Zzprueba Comida Beto";
const C = "Zzprueba Comida Carla";
const D = "Zzprueba Comida Dario";
const nombres = [A, B, C, D];
const id = async (n: string) =>
  (await consultarUna<{ id: string }>(`SELECT id FROM inscripcion_comida WHERE nombre = $1 AND fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date`, [n]))!.id;
// Como el cierre lo decide la hora de inscripción, se fija a mano: A y B «antes», C y D «después».
const fijarHora = (n: string, h: string) =>
  consultar(`UPDATE inscripcion_comida SET hora_inscripcion = $2 WHERE nombre = $1 AND fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date`, [n, h]);

let fallo: unknown = null;

try {
  await consultar(`DELETE FROM inscripcion_comida WHERE nombre = ANY($1)`, [nombres]);
  const antes = await resumenDelComedor(null);

  assert.equal(await inscribirEnBase(A, null, "abierto"), "inscrito");
  assert.equal(await inscribirEnBase(B, null, "abierto"), "inscrito");
  assert.equal(await inscribirEnBase(A, null, "abierto"), "duplicado");
  await fijarHora(A, "07:00:00");
  await fijarHora(B, "07:10:00");
  console.log("✓ antes del cierre entra a la lista y no se duplica");

  assert.equal(await inscribirEnBase(C, null, "espera"), "espera");
  assert.equal(await inscribirEnBase(D, null, "espera"), "espera");
  await fijarHora(C, "09:00:00");
  await fijarHora(D, "09:05:00");
  assert.equal(await inscribirEnBase("Zz", null, "abierto"), "invalido");
  assert.equal(await inscribirEnBase(A, null, "cerrado"), "fuera_de_hora");
  console.log("✓ después del cierre va a la espera; fuera de hora no entra");

  assert.equal(await revisarEsperaEnBase(await id(C), "inscrito", revisor.id), "sin_cupo");
  console.log("✓ sin nadie retirado no hay cupo para la espera");

  assert.equal(await retirarPorIdEnBase(await id(A), "espera"), "ok");
  assert.equal(await retirarPorIdEnBase(await id(A), "espera"), "no_inscrito");
  assert.equal(await retirarPorIdEnBase(await id(B), "cerrado"), "fuera_de_hora");
  console.log("✓ quitarse funciona una vez y no después del almuerzo");

  let r = await resumenDelComedor(null);
  assert.equal(r.para_cocina - antes.para_cocina, 2, "la cifra de cocina no baja al quitarse");
  assert.equal(r.cupos - antes.cupos, 1);

  assert.equal(await revisarEsperaEnBase(await id(C), "inscrito", revisor.id), "ok");
  assert.equal(await revisarEsperaEnBase(await id(D), "inscrito", revisor.id), "sin_cupo");
  assert.equal(await revisarEsperaEnBase(await id(C), "rechazado", revisor.id), "ya_revisada");
  assert.equal(await revisarEsperaEnBase(await id(D), "rechazado", revisor.id), "ok");
  r = await resumenDelComedor(null);
  assert.equal(r.cupos - antes.cupos, 0, "el cupo se gastó");
  console.log("✓ el cupo libre se da a uno solo de la espera; el otro se rechaza");

  assert.equal(await inscribirEnBase(A, null, "espera"), "espera");
  console.log("✓ quien se quitó y vuelve tras el cierre entra a la espera");
} catch (error) {
  fallo = error;
} finally {
  await consultar(`DELETE FROM inscripcion_comida WHERE nombre = ANY($1)`, [nombres]);
  await pool.end();
}

if (fallo) {
  console.error(fallo);
  process.exit(1);
}

console.log("\n✓ Comedor con lista de espera: todas las pruebas pasan");
