// El botón del chofer contra la base: iniciar, tocar dos veces, terminar y retomar sin duplicar. Se deshace todo.
// Uso: npx tsx scripts/probar-viaje-chofer-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { abrirViaje } = await import("../src/server/transporte/viaje");
  const id = async (sql: string, v: unknown[] = []) => ((await una(sql, v)) as unknown as { id: string }).id;
  const chofer = await id(`INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zzchofer', id FROM rol WHERE nombre = 'chofer' RETURNING id`);
  const [h1, h2] = [await id("SELECT id FROM transporte_horario ORDER BY orden LIMIT 1"), await id("SELECT id FROM transporte_horario ORDER BY orden OFFSET 1 LIMIT 1")];
  const cuantos = async () => ((await una("SELECT count(*)::int AS n FROM transporte_viaje WHERE chofer_id = $1", [chofer])) as unknown as { n: number }).n;
  const terminar = (viaje: string) => una("UPDATE transporte_viaje SET estado = 'completado', finalizado_en = now() WHERE id = $1", [viaje]);

  const primero = await abrirViaje(chofer, { horarioId: h1 });
  assert.equal(primero.nuevo, true);
  const otraVez = await abrirViaje(chofer, { horarioId: h1 });
  assert.deepEqual([otraVez.id, otraVez.nuevo, await cuantos()], [primero.id, false, 1], "dos toques, un viaje");

  await terminar(primero.id);
  const retomado = await abrirViaje(chofer, { horarioId: h1 });
  assert.deepEqual([retomado.id, retomado.nuevo, await cuantos()], [primero.id, false, 1], "terminado por error: sigue el mismo y no avisa");
  const fila = (await una("SELECT estado, finalizado_en FROM transporte_viaje WHERE id = $1", [primero.id])) as unknown as { estado: string; finalizado_en: null };
  assert.deepEqual([fila.estado, fila.finalizado_en], ["en_curso", null]);

  await terminar(primero.id);
  const siguiente = await abrirViaje(chofer, { horarioId: h2 });
  assert.deepEqual([siguiente.nuevo, siguiente.horario_id, await cuantos()], [true, h2, 2], "el viaje siguiente sí es nuevo");
});
if (!process.exitCode) console.log("✓ Viaje del chofer: iniciar, doble toque, terminar, retomar y el siguiente");
