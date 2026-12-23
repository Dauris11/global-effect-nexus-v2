// El combustible lo registra contabilidad: el odómetro es opcional y el rendimiento no se inventa cuando falta.
// En una transacción que se deshace. Uso: npx tsx scripts/probar-combustible-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { cargasRecientes, choferesActivos, rendimientoPorMes } = await import("../src/server/transporte/combustible");
  const { claveDia } = await import("../src/lib/fechas");
  const [chofer] = await choferesActivos();

  assert.ok(chofer, "hay un chofer activo para elegir");
  await una(`UPDATE transporte_carga_combustible SET anulada_en = now() WHERE anulada_en IS NULL RETURNING id`, []);

  const carga = (galones: number, odometro: number | null) =>
    una(
      `INSERT INTO transporte_carga_combustible (chofer_id, registrado_por, fecha, galones, monto, odometro)
       VALUES ($1, $1, (now() AT TIME ZONE 'America/Santo_Domingo')::date, $2, 1000, $3) RETURNING id`,
      [chofer.id, galones, odometro],
    );
  const delMes = async () => (await rendimientoPorMes()).find((r) => r.mes === claveDia().slice(0, 7));

  await carga(10, 1000);
  await carga(10, 1200);
  assert.deepEqual([(await delMes())?.km, (await delMes())?.kmPorGalon], [200, 20]);

  await carga(5, null);
  const mes = await delMes();

  assert.deepEqual([mes?.cargas, mes?.galones, mes?.monto, mes?.km, mes?.kmPorGalon], [3, 25, 3000, 200, null]);
  assert.equal((await cargasRecientes(1)).length, 1);
  assert.equal((await cargasRecientes()).filter((c) => !c.anulada && c.registradaPor === chofer.nombre).length, 3);
});
console.log("✓ Combustible: odómetro opcional, rendimiento sin inventar");
