// Excusas del mes (0225 y 0243), en una transacción que se deshace. La reunión y su pase: probar-reunion-mensual-bd.ts.
// Uso: npx tsx scripts/probar-asistencia-excusas-bd.ts
import assert from "node:assert/strict";

import { aplicarMigracion, becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  await aplicarMigracion(una);
  const { crearExcusa, decidirExcusa, excusasDelMes } = await import("../src/server/bienestar/excusas");
  const { planillaDelMes } = await import("../src/server/bienestar/consultas");
  const { condicionEnLaFundacion } = await import("../src/server/estudiantes/portal");
  const { cumpleElMes, estadoReunion, estadoServicio } = await import("../src/lib/servicio-mensual");
  // Un mes sin datos reales: la prueba no choca con nadie.
  const MES = "2031-03";
  const yo = await becadoDePrueba(una);
  const externo = (await una("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz externo', 'externo', 'activo') RETURNING id")).id as unknown as string;
  const mia = async () => (await planillaDelMes(MES)).find((f) => f.estudiante_id === yo.estudiante)!;

  await una("INSERT INTO servicio_mensual_fecha (mes, reunion_fecha) VALUES ($1, (now() AT TIME ZONE 'America/Santo_Domingo')::date - 1)", [MES]);
  await una("INSERT INTO registro_servicio (estudiante_id, mes) VALUES ($1, $2)", [yo.estudiante, MES]);
const pedir = (tipo: "servicio" | "reunion", aprobada = false) => crearExcusa({ estudianteId: yo.estudiante, mes: MES, tipo, motivo: "Zz examen", autorId: yo.usuario, aprobada });
  const textos = async () => ({ titulo: "Zz", mensaje: "Zz" });
  const id = (await pedir("servicio"))!;
  assert.equal(await pedir("servicio"), null, "una sola viva");
  assert.equal(estadoServicio(await mia()), "pendiente", "pedida todavía no excusa");
  assert.ok(await decidirExcusa({ id, decision: "aprobada", respuesta: null, autorId: yo.usuario }, textos));
  assert.equal(estadoServicio(await mia()), "excusado");
  assert.equal((await mia()).hizo_servicio, false, "excusado no es hecho");
  assert.equal(estadoReunion(await mia(), "celebrada"), "pendiente");
  assert.ok(await pedir("reunion"));
  assert.equal(estadoReunion(await mia(), "celebrada"), "excusado", "la de la reunión cuenta desde que se envía");
  assert.ok(await pedir("reunion", true), "administración aprueba la que estaba pedida");
  assert.equal(estadoReunion(await mia(), "celebrada"), "excusado");
  assert.ok(cumpleElMes(await mia()), "excusado de las dos y sin patrocinador: cumple");
  assert.equal(estadoReunion((await condicionEnLaFundacion(yo.estudiante, 200)).find((c) => c.mes === MES), "celebrada"), "excusado", "el portal del estudiante dice lo mismo");
  assert.ok(await decidirExcusa({ id, decision: "rechazada", respuesta: "no", autorId: yo.usuario }, textos));
  assert.equal(estadoServicio(await mia()), "pendiente", "quitada, vuelve a contar");
  assert.ok(await pedir("servicio"), "rechazada, puede pedir otra");
  assert.equal((await excusasDelMes(MES)).length, 2);
  assert.equal((await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1", [yo.usuario])).n, 2, "cada decisión avisa");
  assert.equal(await crearExcusa({ estudianteId: externo, mes: MES, tipo: "servicio", motivo: "x", autorId: yo.usuario, aprobada: true }), null);
  console.log("✓ excusas: pedir, aprobar, quitar y volver a pedir; todas las pantallas leen lo mismo");
});
