// Asistencia por QR, excusas y marcas sueltas (0225), en una transacción que se deshace.
// Uso: npx tsx scripts/probar-asistencia-excusas-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { abrirLista, cerrarLista, codigoActual, codigoValido, marcarPorCodigo, presentesDelMes } = await import("../src/server/bienestar/asistencia");
  const { crearExcusa, decidirExcusa, excusasDelMes } = await import("../src/server/bienestar/excusas");
  const { planillaDelMes } = await import("../src/server/bienestar/consultas");
  const { condicionEnLaFundacion } = await import("../src/server/estudiantes/portal");
  const { cumpleElMes, estadoReunion, estadoServicio } = await import("../src/lib/servicio-mensual");
  // Un mes sin datos reales: la prueba no choca con nadie.
  const MES = "2031-03";
  const yo = await becadoDePrueba(una);
  const externo = (await una("INSERT INTO estudiante (nombre, tipo, estado) VALUES ('Zz externo', 'externo', 'activo') RETURNING id")).id as unknown as string;
  const ahora = Date.now();
  const mia = async () => (await planillaDelMes(MES)).find((f) => f.estudiante_id === yo.estudiante)!;

  assert.equal(await codigoActual(MES), null);
  await abrirLista(MES, yo.usuario);
  const codigo = (await codigoActual(MES, ahora))!;
  assert.notEqual(await codigoActual(MES, ahora + 30_000), codigo, "cambia cada 30 s");
  assert.ok(await codigoValido(MES, codigo, ahora + 4 * 60_000), "aguanta el tiempo de entrar");
  assert.ok(!(await codigoValido(MES, codigo, ahora + 6 * 60_000)), "una foto vieja no vale");
  assert.ok(!(await codigoValido("2031-04", codigo, ahora)), "ni en otro mes");
  assert.ok(!(await codigoValido(MES, "x", ahora)));
  assert.equal(await marcarPorCodigo(externo, MES, codigo, ahora), "sin_expediente");
  assert.equal(await marcarPorCodigo(yo.estudiante, MES, "falso", ahora), "codigo");

  await una("INSERT INTO registro_servicio (estudiante_id, mes, hizo_servicio) VALUES ($1, $2, true)", [yo.estudiante, MES]);
  assert.equal(await marcarPorCodigo(yo.estudiante, MES, codigo, ahora), "ok");
  assert.equal(await marcarPorCodigo(yo.estudiante, MES, codigo, ahora), "ya");
  assert.deepEqual(await presentesDelMes(MES), [yo.estudiante]);
  assert.equal((await mia()).hizo_servicio, true, "el QR no toca el servicio");
  await cerrarLista(MES);
  assert.ok(!(await codigoValido(MES, codigo, ahora)), "cerrada, ningún código vale");
  await abrirLista(MES, yo.usuario);
  assert.ok(!(await codigoValido(MES, codigo, ahora)), "reabrir no revive el de antes");
  console.log("✓ QR: rota, caduca, se cierra, solo becados activos y no toca el servicio");

  await una("UPDATE registro_servicio SET hizo_servicio = false, asistio_reunion = false WHERE estudiante_id = $1", [yo.estudiante]);
  const pedir = (tipo: "servicio" | "reunion", aprobada = false) => crearExcusa({ estudianteId: yo.estudiante, mes: MES, tipo, motivo: "Zz examen", autorId: yo.usuario, aprobada });
  const textos = async () => ({ titulo: "Zz", mensaje: "Zz" });
  const id = (await pedir("servicio"))!;
  assert.equal(await pedir("servicio"), null, "una sola viva");
  assert.equal(estadoServicio(await mia()), "pendiente", "pedida todavía no excusa");
  assert.ok(await decidirExcusa({ id, decision: "aprobada", respuesta: null, autorId: yo.usuario }, textos));
  assert.equal(estadoServicio(await mia()), "excusado");
  assert.equal((await mia()).hizo_servicio, false, "excusado no es hecho");
  assert.ok(await pedir("reunion"));
  assert.ok(await pedir("reunion", true), "administración aprueba la que estaba pedida");
  assert.equal(estadoReunion(await mia()), "excusado");
  assert.ok(cumpleElMes(await mia()), "excusado de las dos y sin patrocinador: cumple");
  assert.equal(estadoReunion((await condicionEnLaFundacion(yo.estudiante, 200)).find((c) => c.mes === MES)), "excusado", "el portal del estudiante dice lo mismo");
  assert.ok(await decidirExcusa({ id, decision: "rechazada", respuesta: "no", autorId: yo.usuario }, textos));
  assert.equal(estadoServicio(await mia()), "pendiente", "quitada, vuelve a contar");
  assert.ok(await pedir("servicio"), "rechazada, puede pedir otra");
  assert.equal((await excusasDelMes(MES)).length, 2);
  assert.equal((await una("SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1", [yo.usuario])).n, 2, "cada decisión avisa");
  assert.equal(await crearExcusa({ estudianteId: externo, mes: MES, tipo: "servicio", motivo: "x", autorId: yo.usuario, aprobada: true }), null);
  console.log("✓ excusas: pedir, aprobar, quitar y volver a pedir; todas las pantallas leen lo mismo");
});
