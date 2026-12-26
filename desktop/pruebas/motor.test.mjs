import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { DENOMINACIONES_DOP, DENOMINACIONES_USD } from "../../src/lib/contabilidad/cajas.ts";
import { Base } from "../main/base.mjs";
import { Motor } from "../main/motor.mjs";
import { denominaciones, hoyEnRD } from "../main/reglas.mjs";
import { CAJA, CHICA, portalFalso } from "./portal-falso.mjs";

const llavero = { cifrar: async (t) => Buffer.from(t).reverse(), descifrar: async (b) => Buffer.from(b).reverse().toString() };
const nuevo = () => join(mkdtempSync(join(tmpdir(), "ge-")), "base.db");
const montar = (portal, archivo = nuevo(), extra = {}) => {
  const base = new Base(archivo, llavero);
  return { archivo, base, motor: new Motor({ base, pedir: portal.pedir, ...extra }) };
};
const ingreso = (monto = 1000) => ({ tipo: "caja_ingreso", datos: { cajaId: CAJA, cuentaId: "i", fecha: hoyEnRD(), concepto: "Aporte secreto", monto, desglose: [{ denominacion: 1000, cantidad: monto / 1000 }] } });
const egreso = (monto) => ({ tipo: "caja_egreso", datos: { ...ingreso(monto).datos, cuentaId: "e" } });

test("con internet, lo registrado sube solo", async () => {
  const p = portalFalso();
  const { motor } = montar(p);
  await motor.sincronizar();
  assert.equal((await motor.registrar(ingreso())).ok, true);
  await motor.sincronizar();
  const e = await motor.estado();
  assert.equal(p.movimientos.length, 1);
  assert.equal(e.conexion, "en_linea");
  assert.deepEqual(e.cuenta, { pendientes: 0, atencion: 0 });
  assert.equal(e.copia.cajas[0].saldo, 6000, "no se cuenta dos veces");
  await motor.apagar();
});

test("sin internet se sigue registrando, sobrevive a cerrar la app y al volver entra una sola vez", async () => {
  const p = portalFalso();
  const a = montar(p);
  await a.motor.sincronizar();
  p.red = false;
  for (let i = 0; i < 3; i++) assert.equal((await a.motor.registrar(ingreso())).ok, true);
  await a.motor.sincronizar();
  assert.equal((await a.motor.estado()).copia.cajas[0].saldo, 8000);
  assert.equal((await a.motor.estado()).conexion, "sin_conexion");
  await a.motor.apagar(); // sin cerrar la base: como si se fuera la luz

  const b = montar(p, a.archivo);
  assert.equal((await b.motor.estado()).cuenta.pendientes, 3);
  p.red = true;
  p.perderRespuesta = true;
  await b.motor.sincronizar();
  assert.equal(p.movimientos.length, 3, "el portal sí las registró");
  assert.equal((await b.motor.estado()).cuenta.pendientes, 3, "la PC no se enteró");
  p.perderRespuesta = false;
  await b.motor.sincronizar();
  assert.equal(p.movimientos.length, 3, "el reintento no duplica");
  const e = await b.motor.estado();
  assert.equal(e.cuenta.pendientes, 0);
  assert.equal(e.copia.cajas[0].saldo, 8000);
  assert.deepEqual(e.cola.map((o) => o.resultado.numero), [100, 101, 102], "en orden y con número definitivo");
  await b.motor.apagar();
});

test("dos egresos sin internet no gastan el mismo billete", async () => {
  const p = portalFalso();
  const { motor } = montar(p);
  await motor.sincronizar();
  p.red = false;
  assert.equal((await motor.registrar(egreso(4000))).ok, true);
  assert.equal((await motor.registrar(egreso(2000))).error, "saldo_insuficiente");
  assert.equal((await motor.registrar(egreso(1000))).ok, true);
  assert.equal((await motor.registrar({ ...ingreso(), datos: { ...ingreso().datos, monto: 999 } })).error, "desglose_no_coincide");
  assert.equal((await motor.registrar({ ...ingreso(), datos: { ...ingreso().datos, fecha: "2026-01-10" } })).error, "periodo_cerrado");
  assert.equal((await motor.registrar({ tipo: "caja_chica_gasto", datos: { cajaId: CHICA, fecha: hoyEnRD(), concepto: "Cloro", entregadoA: "", monto: 500, desglose: [{ denominacion: 500, cantidad: 1 }] } })).error, "entregado_requerido");
  await motor.apagar();
});

test("lo que el portal rechaza queda para corregir y vuelve a subir", async () => {
  const p = portalFalso();
  const { motor } = montar(p);
  await motor.sincronizar();
  p.rechazar = "caja_cerrada";
  await motor.registrar(ingreso());
  await motor.sincronizar();
  let e = await motor.estado();
  assert.equal(e.cuenta.atencion, 1);
  assert.equal(e.cola[0].error, "caja_cerrada");
  assert.equal(e.copia.cajas[0].saldo, 5000, "lo rechazado no mueve la caja");
  p.rechazar = null;
  assert.equal((await motor.corregir(e.cola[0].id, ingreso(2000).datos)).ok, true);
  await motor.sincronizar();
  e = await motor.estado();
  assert.equal(p.movimientos[0].monto, 2000);
  assert.equal(motor.descartar(e.cola[0].id).error, "ya_subio");
  await motor.apagar();
});

test("cada persona tiene su cola: no sube con la sesión de otra", async () => {
  const p = portalFalso();
  const ana = p.persona;
  const { motor } = montar(p);
  await motor.sincronizar();
  p.red = false;
  await motor.registrar(ingreso());
  p.red = true;
  p.persona = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await motor.sincronizar();
  assert.equal(p.movimientos.length, 0);
  assert.equal((await motor.estado()).cola.length, 0, "la otra persona no ve lo de Ana");
  p.persona = ana;
  await motor.sincronizar();
  assert.equal(p.movimientos.length, 1, "al volver Ana, sube lo suyo");
  await motor.apagar();
});

test("sin sesión, retirado o vencido no se ven los datos, y la cola se conserva", async () => {
  const p = portalFalso();
  let hora = Date.now();
  const { motor } = montar(p, undefined, { ahora: () => hora });
  await motor.sincronizar();
  p.red = false;
  await motor.registrar(ingreso());
  p.red = true;
  p.negar = "sin_sesion";
  await motor.sincronizar();
  let e = await motor.estado();
  assert.deepEqual([e.acceso.motivo, e.copia, e.cola, e.cuenta.pendientes], ["cerrada", undefined, undefined, 1]);
  await assert.rejects(motor.registrar(ingreso()), /cerrado/);
  p.negar = null;
  p.red = false;
  hora += 15 * 86_400_000;
  p.red = true;
  await motor.sincronizar();
  assert.equal(p.movimientos.length, 1, "al entrar de nuevo, sube");
  p.red = false;
  hora += 15 * 86_400_000;
  assert.equal((await motor.estado()).acceso.motivo, "vencida");
  hora -= 15 * 86_400_000;
  assert.equal((await motor.estado()).acceso.motivo, "vencida", "atrasar el reloj no la reabre");
  p.red = true;
  p.negar = "equipo_retirado";
  await motor.sincronizar();
  assert.equal((await motor.estado()).acceso.motivo, "sin_copia");
  await motor.apagar();
});

test("en el disco no queda nada legible", async () => {
  const p = portalFalso();
  const { motor, archivo, base } = montar(p);
  await motor.sincronizar();
  p.red = false;
  await motor.registrar(ingreso());
  await motor.apagar();
  base.cerrar();
  const crudo = readFileSync(archivo).toString("latin1");
  for (const texto of ["Aporte secreto", "Suplidora", "Contable de prueba", "Caja #1"]) assert.ok(!crudo.includes(texto), texto);
});

test("los billetes son los mismos del portal", () => {
  assert.deepEqual(denominaciones("DOP"), DENOMINACIONES_DOP.map((d) => d.valor));
  assert.deepEqual(denominaciones("USD"), DENOMINACIONES_USD.map((d) => d.valor));
});
