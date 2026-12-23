// El chofer marca a TODOS los pasajeros y el reporte cuenta quiénes subieron, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-abordaje-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { marcarAbordajeEnBase } = await import("../src/server/transporte/abordaje");
  const { obtenerPasajerosHorario } = await import("../src/server/transporte/consultas");
  const { resumenGuagua, viajesMasLlenos } = await import("../src/server/reportes/transporte");
  const { SQL_HOY_RD } = await import("../src/lib/fecha-rd");
  const yo = await becadoDePrueba(una, "Zz recurrente");
  const h = await una("SELECT h.id, h.ruta_id FROM transporte_horario h WHERE h.activo ORDER BY h.hora_salida LIMIT 1");
  const { a, b } = await una("SELECT (array_agg(id))[1] AS a, (array_agg(id))[2] AS b FROM transporte_parada");
  const [horario, abordaje, destino] = [h.id, a, b] as unknown as string[];
  const { hoy, manana } = (await una(`SELECT ${SQL_HOY_RD}::text AS hoy, (${SQL_HOY_RD} + 1)::text AS manana`)) as unknown as { hoy: string; manana: string };

  await una(`INSERT INTO transporte_inscripcion_recurrente (estudiante_id, horario_id, dia_semana, parada_abordaje_id, parada_destino_id, activo) VALUES ($1, $2, extract(isodow FROM ${SQL_HOY_RD})::smallint, $3, $4, true)`, [yo.estudiante, horario, abordaje, destino]);
  const invitado = (await una(`INSERT INTO transporte_inscripcion_diaria (horario_id, fecha, nombre_beneficiario, parada_abordaje_id, parada_destino_id, via) VALUES ($1, ${SQL_HOY_RD}, 'Zz invitado', $2, $3, 'asistida') RETURNING id::text AS id`, [horario, abordaje, destino])).id as unknown as string;
  const lista = async () => (await obtenerPasajerosHorario(horario)).filter((p) => p.nombre.startsWith("Zz "));

  assert.deepEqual((await lista()).map((p) => [p.clave, p.presente]).sort(), [[invitado, false], [yo.estudiante, false]].sort());
  assert.equal(await marcarAbordajeEnBase(horario, yo.estudiante, true, yo.usuario), "Zz recurrente");
  assert.equal(await marcarAbordajeEnBase(horario, invitado, true, yo.usuario), "Zz invitado");
  assert.ok((await lista()).every((p) => p.presente));
  assert.equal(await marcarAbordajeEnBase(horario, yo.usuario, true, yo.usuario), null, "quien no va en el viaje no se marca");
  console.log("✓ el chofer marca al recurrente y al puntual, y a nadie ajeno al viaje");

  const p = { desde: hoy, hasta: manana } as Parameters<typeof resumenGuagua>[0];
  await una("DELETE FROM transporte_viaje WHERE fecha = $1::date", [hoy]);
  await una("INSERT INTO transporte_viaje (horario_id, chofer_id, fecha, estado) VALUES ($1, $2, $3::date, 'completado')", [horario, yo.usuario, hoy]);
  assert.equal((await resumenGuagua(p)).subieron, 2);
  await marcarAbordajeEnBase(horario, invitado, false, yo.usuario);
  assert.equal((await lista()).find((x) => x.clave === invitado)!.presente, false, "deshacer lo quita");
  assert.equal((await viajesMasLlenos(p))[0].subieron, 1);
  await marcarAbordajeEnBase(horario, yo.estudiante, false, yo.usuario);
  assert.equal((await viajesMasLlenos(p))[0].subieron, null, "sin marcas no es cero: no se sabe");
  console.log("✓ el reporte cuenta a quienes subieron y distingue «nadie» de «no se marcó»");
});
