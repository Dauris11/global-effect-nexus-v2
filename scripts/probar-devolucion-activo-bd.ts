/**
 * Fecha de devolución de un equipo, contra la base y sin dejar rastro: todo va en una transacción que se deshace.
 * Uso: npx tsx --env-file=.env.local scripts/probar-devolucion-activo-bd.ts
 */
import assert from "node:assert/strict";

import { enTransaccion } from "@/lib/db";
import { esDiaValido } from "@/lib/inventario";
import { aplicarOperacion, type OperacionActivo } from "@/server/inventario/operar";
import { SQL_POR_VOLVER } from "@/server/prioridades/providers/inventario";

const DESHACER = new Error("deshacer");

async function principal() {
  assert.ok(esDiaValido("2028-02-29"));
  for (const malo of ["2027-02-31", "2027-13-01", "mañana", "2027-1-1", ""]) assert.ok(!esDiaValido(malo), malo);

  await enTransaccion(async (c) => {
    const { rows: gente } = await c.query<{ id: string }>(`SELECT id FROM usuario WHERE activo LIMIT 2`);
    const [ana, luis] = gente.map((g) => g.id);
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO inventario_activo (codigo, nombre, categoria, ubicacion, estado, codigo_qr)
       SELECT 'PRUEBA-DEV', 'Prueba', categoria, 'Prueba', 'operativo', 'PRUEBA-DEV' FROM inventario_activo LIMIT 1 RETURNING id`,
    );
    const id = rows[0].id;
    const hacer = (operacion: OperacionActivo, devolucion: string | null = null, responsable: string | null = null) =>
      aplicarOperacion(c, { id, operacion, responsable, devolucion, nota: null, por: ana });
    const como = async () => (await c.query(`SELECT estado, fecha_devolucion::text AS dia, responsable_id AS quien FROM inventario_activo WHERE id = $1`, [id])).rows[0];
    const avisa = async (hoy: string) => (await c.query<{ id: string }>(SQL_POR_VOLVER, [hoy])).rows.some((f) => f.id === id);

    assert.ok(await hacer("prestar", "2027-01-10", ana));
    assert.deepEqual(await como(), { estado: "prestado", dia: "2027-01-10", quien: ana });
    assert.equal(await avisa("2027-01-09"), false, "antes de la fecha no avisa");
    assert.equal(await avisa("2027-01-10"), true, "avisa el mismo día");
    assert.equal(await avisa("2027-02-01"), true, "y mientras siga fuera");
    await hacer("custodio", null, luis);
    assert.deepEqual(await como(), { estado: "prestado", dia: "2027-01-10", quien: luis }, "cambiar de custodio conserva la fecha");
    await hacer("devolver");
    assert.deepEqual(await como(), { estado: "operativo", dia: null, quien: luis }, "devolver la borra");
    assert.equal(await avisa("2027-02-01"), false, "devuelto ya no avisa");
    await hacer("mantenimiento", "2027-01-15");
    assert.equal(await avisa("2027-01-15"), true, "el mantenimiento también avisa");
    await hacer("baja");
    assert.equal((await como()).dia, null, "la baja la borra");
    await hacer("prestar", null, ana);
    assert.equal(await avisa("2099-01-01"), false, "sin fecha no hay aviso");
    assert.equal((await c.query(`SELECT 1 FROM inventario_historial WHERE activo_id = $1`, [id])).rowCount, 6, "una línea por movimiento");
    assert.equal(await aplicarOperacion(c, { id: "00000000-0000-0000-0000-000000000000", operacion: "devolver", responsable: null, devolucion: null, nota: null, por: ana }), false);
    throw DESHACER;
  }).catch((e) => {
    if (e !== DESHACER) throw e;
  });
  console.log("✓ fecha de devolución: todo bien, nada guardado");
  process.exit(0);
}

principal().catch((e) => {
  console.error("✗", e.message);
  process.exit(1);
});
