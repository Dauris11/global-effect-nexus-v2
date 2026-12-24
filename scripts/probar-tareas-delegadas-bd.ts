/**
 * «Esperando a otros»: las tareas que reparto, contra la base y sin dejar rastro (transacción que se deshace).
 * Uso: npx tsx --env-file=.env.local scripts/probar-tareas-delegadas-bd.ts
 */
import assert from "node:assert/strict";

import { enTransaccion } from "@/lib/db";
import { pasarTarea } from "@/server/operaciones/reasignar";
import { itemsDeTareas, SQL_TAREAS, type FilaTarea } from "@/server/prioridades/providers/tareas";

const DESHACER = new Error("deshacer");
const HOY = "2027-01-10";

async function principal() {
  await enTransaccion(async (c) => {
    const { rows: gente } = await c.query<{ id: string }>(
      `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.activo AND r.nombre NOT IN ('estudiante', 'developer') LIMIT 3`,
    );
    const [ana, luis, eva] = gente.map((g) => g.id);
    const crear = async (limite: string | null, asignados: string[], por: string | null) => {
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO tarea (titulo, visibilidad, estado, prioridad, fecha_limite) VALUES ('Prueba', 'asignados', 'por_hacer', 'media', $1::date) RETURNING id`,
        [limite],
      );
      for (const a of asignados) await c.query(`INSERT INTO tarea_asignado (tarea_id, usuario_id, asignado_por) VALUES ($1, $2, $3)`, [rows[0].id, a, por]);
      return rows[0].id;
    };
    const ver = async (quien: string, id: string, owner = false) =>
      itemsDeTareas((await c.query<FilaTarea>(SQL_TAREAS, [quien, owner, HOY])).rows, quien, HOY).filter((i) => i.id.endsWith(id));

    const una = await crear("2027-01-02", [luis], ana);
    const [deAna] = await ver(ana, una);
    assert.ok(deAna.esperandoA, "la que repartí está en espera");
    assert.equal(deAna.responsableId, luis);
    assert.equal(deAna.tipo, "tarea_vencida");
    assert.equal((await ver(luis, una))[0].esperandoA, undefined, "a quien la tiene le toca hacerla");
    assert.equal((await ver(eva, una)).length, 0, "a los demás no les sale");
    assert.equal((await ver(eva, una, true))[0].esperandoA, undefined, "dirección la ve como atrasada de otro");
    assert.equal((await ver(ana, una, true)).length, 1, "si dirección la repartió, sale una sola vez");

    assert.ok((await ver(ana, await crear(null, [luis], ana)))[0].esperandoA, "sin fecha también espera");
    const varias = (await ver(ana, await crear("2027-01-10", [luis, eva], ana)))[0];
    assert.match(varias.esperandoA ?? "", /, /, "nombra a todas las personas");
    assert.equal(varias.responsableId, undefined, "con varias no se adivina a quién reasignar");
    const compartida = await crear("2027-01-11", [ana, luis], ana);
    assert.equal((await ver(ana, compartida))[0].esperandoA, undefined, "si también la tengo, es mía");
    assert.equal((await ver(ana, await crear("2027-06-01", [ana, luis], ana))).length, 0, "ni aunque la mía sea lejana");
    assert.equal((await ver(ana, await crear("2027-01-11", [luis], null))).length, 0, "sin autor guardado no se inventa");

    assert.equal(await pasarTarea(c, { tareaId: una, de: luis, a: eva, por: ana }), "ok");
    assert.equal((await ver(ana, una))[0].responsableId, eva, "reasignada, espero a la nueva persona");
    await c.query(`UPDATE tarea SET estado = 'completada' WHERE id = $1`, [una]);
    assert.equal((await ver(ana, una)).length, 0, "terminada, deja de esperar");
    throw DESHACER;
  }).catch((e) => {
    if (e !== DESHACER) throw e;
  });
  console.log("✓ tareas delegadas: todo bien, nada guardado");
  process.exit(0);
}

principal().catch((e) => {
  console.error("✗", e.message);
  process.exit(1);
});
