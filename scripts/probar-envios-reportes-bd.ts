// Envío programado de reportes (0226), en una transacción que se deshace: nada llega a Resend.
// Uso: npx tsx scripts/probar-envios-reportes-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { encolarReportesDeHoy, guardarEnvio, reportesQueRecibe } = await import("../src/server/reportes/envios");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { REPORTES_ENVIABLES } = await import("../src/lib/reportes-envio");
  const persona = async (rol: string) => (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id as unknown as string;
  const [dueno, docente] = [await persona("owner"), await persona("docente")];

  await una("UPDATE reporte_envio SET proximo = proximo + 3650");
  assert.deepEqual(await reportesQueRecibe((await usuarioSesionDe(dueno))!), [...REPORTES_ENVIABLES]);
  const delDocente = await reportesQueRecibe((await usuarioSesionDe(docente))!);
  assert.ok(!delDocente.includes("ia") && !delDocente.includes("equipo"), "el docente no recibe uso de IA ni equipo");

  for (const [i, reporte] of REPORTES_ENVIABLES.entries()) await guardarEnvio({ usuarioId: dueno, reporte, formato: i % 2 ? "xlsx" : "pdf", frecuencia: "semanal", autorId: dueno });
  assert.equal(await encolarReportesDeHoy(), 0, "recién programado no sale hoy");
  await una("UPDATE reporte_envio SET proximo = current_date - 1 WHERE usuario_id = $1", [dueno]);
  await guardarEnvio({ usuarioId: docente, reporte: "ia", formato: "pdf", frecuencia: "diario", autorId: dueno });
  await una("UPDATE reporte_envio SET proximo = current_date - 1 WHERE usuario_id = $1", [docente]);

  assert.equal(await encolarReportesDeHoy(), REPORTES_ENVIABLES.length);
  assert.equal((await una("SELECT ultimo_estado FROM reporte_envio WHERE usuario_id = $1", [docente])).ultimo_estado, "sin_permiso");
  const c = (await una("SELECT count(*)::int AS n, min(length(adjuntos->0->>'content'))::int AS menor, bool_and(adjuntos->0->>'filename' ~ '\\.(pdf|xlsx)$') AS nombres FROM correo_cola WHERE tipo = 'reporte' AND destinatario = (SELECT email FROM usuario WHERE id = $1)", [dueno])) as unknown as { n: number; menor: number; nombres: boolean };
  assert.ok(c.n === REPORTES_ENVIABLES.length && c.menor > 1500 && c.nombres, JSON.stringify(c));
  assert.equal(await encolarReportesDeHoy(), 0, "no se repite");
  console.log(`✓ los ${c.n} reportes se arman y salen con su archivo una sola vez; sin permiso no se envía`);
});
