// El período vigente sale de sus fechas, no del estado que alguien cambia a mano: con el nuevo todavía «planificado»,
// el docente de 360 ve sus clases. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-periodo-por-fechas-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { calendarioDelMes } = await import("../src/server/calendario/consultas");
  const { periodosDisponibles } = await import("../src/server/global360/consultas");
  const periodo = async (nombre: string, estado: string, desde: string, hasta: string) =>
    (await una("INSERT INTO periodo (nombre, tipo, estado, fecha_inicio, fecha_fin) VALUES ($1, 'cuatrimestre', $2, $3, $4) RETURNING id", [nombre, estado, desde, hasta])).id as string;
  const nuevo = await periodo("ZZ nuevo", "planificado", "2041-01-10", "2041-04-30");
  const viejo = await periodo("ZZ viejo", "activo", "2019-09-01", "2019-12-19");
  const docente = (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zzdocente', id FROM rol WHERE nombre = 'docente' RETURNING id")).id as string;
  const materia = (await una("INSERT INTO materia_360 (nombre, activa, docente_id, horario) VALUES ('Zzmateria', true, $1, 'Sábados 08:00 - 10:00') RETURNING id", [docente])).id as string;
  const { estudiante } = await becadoDePrueba(una);
  const clases = async (mes: string) =>
    (await calendarioDelMes({ usuarioId: docente, rol: "docente", imparteDocencia: true, verReuniones: false, atiendeCitas: false, mes })).filter((e) => e.origen === "clase").length;

  assert.equal(await clases("2041-02"), 0, "sin inscritos no hay clase que dar");
  await una("INSERT INTO inscripcion_360 (estudiante_id, materia_id, periodo_id, estado) VALUES ($1, $2, $3, 'cursando')", [estudiante, materia, nuevo]);
  assert.ok((await clases("2041-02")) >= 4, "período empezado aunque siga «planificado»");
  assert.equal(await clases("2041-06"), 0, "fuera de sus fechas no hay clase");
  await una("UPDATE periodo SET no_se_dara = true WHERE id = $1", [nuevo]);
  assert.equal(await clases("2041-02"), 0, "un período que no se dará no pone clases");

  const ids = (await periodosDisponibles()).map((p) => p.id);
  assert.ok(ids.includes(nuevo));
  assert.ok(!ids.includes(viejo), "a un período terminado no se le abre prematrícula aunque siga «activo»");
  console.log("✓ el período vigente sale de sus fechas; nada guardado");
});
