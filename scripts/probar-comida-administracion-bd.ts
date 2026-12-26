// Administración apunta y quita becados del almuerzo de hoy. Todo dentro de una transacción que se deshace.
// Uso: npx tsx scripts/probar-comida-administracion-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { estudiantesSinInscribir, inscribirEnBase, inscribirEstudianteEnBase, inscripcionDeHoy, retirarPorIdEnBase, revisarEsperaEnBase } = await import("../src/server/comida/nucleo");
  const { resumenDelComedor } = await import("../src/server/comida/consultas");
  const HOY = "(now() AT TIME ZONE 'America/Santo_Domingo')::date";
  const filas = async (nombre: string) => (await una(`SELECT count(*)::int AS n FROM inscripcion_comida WHERE lower(nombre) = lower($1) AND fecha = ${HOY}`, [nombre])).n as unknown as number;
  const hora = (id: string, h: string) => una("UPDATE inscripcion_comida SET hora_inscripcion = $2 WHERE id = $1", [id, h]);
  const libre = async (id: string) => (await estudiantesSinInscribir()).some((e) => e.id === id);
  const revisor = (await una("SELECT id FROM usuario LIMIT 1")).id as unknown as string;

  // La base puede tener movimiento de hoy: se aparta dentro de la transacción para que los cupos sean solo los de aquí.
  await una(`DELETE FROM inscripcion_comida WHERE fecha = ${HOY}`);

  const ana = await becadoDePrueba(una, "Zzadmin Ana");
  const beto = await becadoDePrueba(una, "Zzadmin Beto", false);
  const externo = await becadoDePrueba(una, "Zzadmin Externo", false);
  await una("UPDATE estudiante SET estado = 'retirado' WHERE id = $1", [externo.estudiante]);

  assert.ok(await libre(ana.estudiante));
  assert.ok(!(await libre(externo.estudiante)), "quien no está activo no se ofrece");
  assert.equal(await inscribirEstudianteEnBase(externo.estudiante, "abierto"), "invalido");
  assert.equal(await inscribirEstudianteEnBase(ana.estudiante, "antes"), "fuera_de_hora");
  assert.equal(await inscribirEstudianteEnBase(ana.estudiante, "cerrado"), "fuera_de_hora");
  assert.equal(await inscribirEstudianteEnBase(ana.estudiante, "abierto"), "inscrito");
  assert.equal(await inscribirEstudianteEnBase(ana.estudiante, "abierto"), "duplicado");
  assert.ok(!(await libre(ana.estudiante)), "ya apuntada, no se ofrece otra vez");
  console.log("✓ apunta a un becado activo, una sola vez y en su horario");

  // Beto se apuntó en la página pública con minúsculas: es la misma persona.
  assert.equal(await inscribirEnBase("zzadmin beto", null, "abierto"), "inscrito");
  assert.ok(!(await libre(beto.estudiante)));
  assert.equal(await inscribirEstudianteEnBase(beto.estudiante, "abierto"), "duplicado");
  assert.equal(await filas("Zzadmin Beto"), 1);
  console.log("✓ quien se apuntó en la página pública con otras mayúsculas no come dos veces");

  // Dos becados con el mismo nombre: no se puede revivir la fila del otro.
  const otraAna = await becadoDePrueba(una, "Zzadmin Ana", false);
  const filaAna = (await inscripcionDeHoy(ana.estudiante))!;
  await hora(filaAna, "07:00:00");
  await hora((await inscripcionDeHoy(beto.estudiante))!, "07:05:00");
  assert.equal(await inscripcionDeHoy(otraAna.estudiante), null);
  assert.equal(await inscribirEstudianteEnBase(otraAna.estudiante, "abierto"), "duplicado");

  assert.equal(await retirarPorIdEnBase(filaAna, "cerrado"), "fuera_de_hora");
  assert.equal(await retirarPorIdEnBase(filaAna, "espera"), "ok");
  assert.equal(await retirarPorIdEnBase(filaAna, "espera"), "no_inscrito");
  assert.equal(await inscribirEstudianteEnBase(otraAna.estudiante, "abierto"), "duplicado", "no revive la fila de su tocaya");
  let r = await resumenDelComedor(null);
  assert.deepEqual([r.para_cocina, r.comen, r.cupos], [2, 1, 1]);
  console.log("✓ quitar deja la fila tachada y el plato libre, y no confunde a dos con el mismo nombre");

  // Quitada por error después del cierre: vuelve a la espera, su plato sigue libre y se le puede devolver.
  assert.equal(await inscribirEstudianteEnBase(ana.estudiante, "espera"), "espera");
  r = await resumenDelComedor(null);
  assert.deepEqual([r.para_cocina, r.en_espera, r.cupos], [2, 1, 1]);
  assert.equal(await revisarEsperaEnBase(filaAna, "inscrito", revisor), "ok");
  r = await resumenDelComedor(null);
  assert.deepEqual([r.comen, r.cupos], [2, 0]);
  console.log("✓ quien se quitó por error tras el cierre recupera su propio plato");

  await una("UPDATE inscripcion_comida SET servido = true WHERE id = $1", [filaAna]);
  assert.equal(await retirarPorIdEnBase(filaAna, "espera"), "no_inscrito");
  await una(`UPDATE inscripcion_comida SET servido = false, fecha = ${HOY} - 1 WHERE id = $1`, [filaAna]);
  assert.equal(await retirarPorIdEnBase(filaAna, "espera"), "no_inscrito");
  console.log("✓ no se quita a quien ya comió ni se toca la lista de otro día");
});
