/**
 * Reasignar una tarea, contra la base y sin dejar rastro: todo va en una transacción que se deshace.
 * Uso: npx tsx --env-file=.env.local scripts/probar-reasignar-tarea-bd.ts
 */
import assert from "node:assert/strict";

import { enTransaccion } from "@/lib/db";
import { pasarTarea } from "@/server/operaciones/reasignar";

const DESHACER = new Error("deshacer");

async function principal() {
  await enTransaccion(async (c) => {
    const { rows: gente } = await c.query<{ id: string }>(
      `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre NOT IN ('estudiante', 'developer') LIMIT 3`,
    );
    const { rows: est } = await c.query<{ id: string }>(
      `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'estudiante' LIMIT 1`,
    );
    const [ana, luis, eva] = gente.map((g) => g.id);
    const { rows } = await c.query<{ id: string }>(`INSERT INTO tarea (titulo, visibilidad, estado, prioridad) VALUES ('Prueba reasignar', 'asignados', 'por_hacer', 'media') RETURNING id`);
    const tareaId = rows[0].id;
    const tienen = async () => (await c.query<{ usuario_id: string }>(`SELECT usuario_id FROM tarea_asignado WHERE tarea_id = $1 ORDER BY usuario_id`, [tareaId])).rows.map((f) => f.usuario_id);
    const avisos = async () => (await c.query(`SELECT 1 FROM notificacion WHERE titulo = 'Prueba reasignar'`)).rowCount;
    const pasar = (de: string, a: string) => pasarTarea(c, { tareaId, de, a, por: ana });

    await c.query(`INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2), ($1, $3)`, [tareaId, ana, eva]);

    assert.equal(await pasar(ana, ana), "invalido", "a la misma persona");
    assert.equal(await pasar(ana, est[0].id), "invalido", "a un estudiante");
    assert.deepEqual(await tienen(), [ana, eva].sort(), "lo inválido no cambia nada");
    assert.equal(await pasar(ana, luis), "ok");
    assert.deepEqual(await tienen(), [luis, eva].sort(), "las demás asignadas se quedan");
    assert.equal(await avisos(), 1, "avisa a quien la recibe");
    assert.equal(await pasar(ana, luis), "ya_cambio", "quien ya no la tiene");
    assert.equal(await pasar(luis, eva), "ok");
    assert.deepEqual(await tienen(), [eva], "si ya la tenía, no se duplica");
    assert.equal(await avisos(), 1, "ni se le avisa otra vez");
    await c.query(`UPDATE tarea SET estado = 'completada' WHERE id = $1`, [tareaId]);
    assert.equal(await pasar(eva, luis), "ya_cambio", "una terminada no se reasigna");
    throw DESHACER;
  }).catch((e) => {
    if (e !== DESHACER) throw e;
  });
  console.log("✓ reasignar: 11 comprobaciones, nada guardado");
  process.exit(0);
}

principal().catch((e) => {
  console.error("✗", e.message);
  process.exit(1);
});
