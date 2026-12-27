// Lo que Elly dejó preparado a nombre de quien se fue, o le tocaba a otra persona, cambia de manos. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-elly-relevo-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { turnoDeElly } = await import("../src/server/ia/turno-diario");
  const { tareasDeElly } = await import("../src/server/ia/trabajo-solo");
  const { registrarAccion } = await import("../src/server/ia/cadena");
  const { laborableTras } = await import("../src/server/ia/preparar");
  const { diaEnRD } = await import("../src/lib/fechas");
  const cuenta = async (rol: string) => ({ id: (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1::text, id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id as string });
  const [admin, owner] = [await cuenta("admin"), await cuenta("owner")];

  const real = diaEnRD();
  const hoy = [0, 6].includes(new Date(`${real}T12:00:00Z`).getUTCDay()) ? laborableTras(real, 1) : real;
  const vencida = (await una("INSERT INTO tarea (titulo, estado, prioridad, fecha_limite) VALUES ('Zz vencida', 'por_hacer', 'media', (now() AT TIME ZONE 'America/Santo_Domingo')::date - 2) RETURNING id")).id as string;
  await una("INSERT INTO tarea_asignado (tarea_id, usuario_id) VALUES ($1, $2)", [vencida, admin.id]);
  const responsable = await cuenta("admin");
  const proyecto = (await una("INSERT INTO proyecto (nombre, estado, fecha_fin, responsable_id) VALUES ('Zz proyecto', 'en_progreso', (now() AT TIME ZONE 'America/Santo_Domingo')::date - 5, $1) RETURNING id", [responsable.id])).id as string;
  const duenas = (estado: string) => una("SELECT count(*)::int AS n, min(usuario_id::text) AS quien FROM ai_accion WHERE herramienta = 'reprogramar_tarea' AND argumentos->>'tarea_id' = $1 AND estado = $2", [vencida, estado]) as unknown as Promise<{ n: number; quien: string }>;
  const tareaDelProyecto = () => una("SELECT ta.usuario_id AS quien FROM tarea t JOIN tarea_asignado ta ON ta.tarea_id = t.id WHERE t.metadata->>'elly' = 'proyecto:' || $1::text", [proyecto]) as unknown as Promise<{ quien: string }>;

  const vista = (await una("SELECT fecha_limite::text AS f FROM tarea WHERE id = $1", [vencida])).f as string;

  // Como lo dejó el turno de ayer: la propuesta a nombre de una persona y la tarea del proyecto en manos de otra.
  await registrarAccion({ usuarioId: admin.id, agente: "agente_admin", herramienta: "reprogramar_tarea", argumentos: { tarea_id: vencida, nueva_fecha: laborableTras(hoy, 2), fecha_vista: vista, turno: hoy }, estado: "propuesta" });
  await tareasDeElly(hoy, [responsable.id]);
  assert.equal((await tareaDelProyecto()).quien, responsable.id);

  await una("UPDATE usuario SET activo = false WHERE id = $1", [admin.id]);
  await una("UPDATE proyecto SET responsable_id = $2 WHERE id = $1", [proyecto, owner.id]);
  await turnoDeElly({ hoy, soloA: [admin.id] });
  assert.equal((await duenas("rechazada")).n, 1, "la propuesta de quien se fue se cierra y deja de frenar a los demás");
  await tareasDeElly(hoy, [responsable.id, owner.id]);
  assert.equal((await tareaDelProyecto()).quien, owner.id, "la tarea de Elly pasa al nuevo responsable");

  // Si alguien del equipo la puso en otras manos, ahí se queda.
  const docente = await cuenta("docente");
  await una("UPDATE tarea_asignado SET usuario_id = $2 WHERE tarea_id = (SELECT id FROM tarea WHERE metadata->>'elly' = 'proyecto:' || $1::text)", [proyecto, docente.id]);
  await una("UPDATE proyecto SET responsable_id = $2 WHERE id = $1", [proyecto, responsable.id]);
  await tareasDeElly(hoy, [responsable.id, owner.id, docente.id]);
  assert.equal((await tareaDelProyecto()).quien, docente.id, "una reasignación hecha a mano se respeta");

  console.log("✓ el relevo de Elly: propuestas y tareas pasan a quien sigue; nada guardado");
});
