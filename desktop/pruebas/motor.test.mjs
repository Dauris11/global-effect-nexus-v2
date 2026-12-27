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
  assert.equal((await motor.descartar(e.cola[0].id)).error, "ya_subio");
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

// --- los registros que no son de caja

const hoy = hoyEnRD();
const ficha = { tipo: "juridica", proposito: "gasto", identificacion: "131-00000-1", nombre: "Zeta", actividad_economica: "Venta", direccion: "La Vega", condiciones: "15" };
const facturaDe = (proveedor) => ({ tipo: "factura_borrador", datos: { proveedor, fecha_emision: hoy, fecha_vencimiento: hoy, moneda: "DOP", subtotal: "100", cuenta_gasto_id: "f", concepto: "Con proveedor nuevo", ncf: "" } });
const carga = (datos = {}) => ({ tipo: "combustible", datos: { chofer: "c", fecha: hoy, galones: "10", monto: 500, odometro: "", ncf: "", cajaId: CHICA, bancoId: "", desglose: [{ denominacion: 500, cantidad: 1 }], ...datos } });
const foto = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 1, 2]), mime: "image/jpeg", nombre: "recibo.jpg" };

test("un proveedor anotado sin internet sirve ya en una factura, y ella espera a que él entre", async () => {
  const p = portalFalso();
  const { motor } = montar(p);
  await motor.sincronizar();
  p.red = false;
  assert.equal((await motor.registrar({ tipo: "proveedor", datos: ficha })).ok, true);
  const nuevo = (await motor.estado()).copia.proveedores.find((x) => x.nombre === "Zeta");
  assert.equal(nuevo.dias, 15);
  assert.equal((await motor.registrar({ tipo: "proveedor", datos: { ...ficha, identificacion: "131000001" } })).error, "identificacion_repetida", "con o sin guiones es el mismo");
  assert.equal((await motor.registrar(facturaDe(nuevo.id))).ok, true);
  assert.equal((await motor.descartar(nuevo.id)).error, "proveedor_en_uso");

  Object.assign(p, { red: true, rechazar: "identificacion_repetida", rechazarSolo: "proveedor" });
  await motor.sincronizar();
  assert.deepEqual((await motor.estado()).cola.map((o) => o.estado), ["atencion", "pendiente"], "la factura no se manda ni se marca mal");
  p.rechazar = null;
  assert.equal((await motor.corregir(nuevo.id, { ...ficha, identificacion: "131000002" })).ok, true);
  await motor.sincronizar();
  await motor.sincronizar();
  assert.deepEqual(p.recibidas.map((o) => o.tipo), ["proveedor", "factura_borrador"], "en ese orden");
  assert.equal(p.recibidas[1].datos.proveedor, p.recibidas[0].id);
  assert.equal((await motor.estado()).cuenta.pendientes, 0);
  await motor.apagar();
});

test("el combustible y la caja chica no gastan el mismo billete", async () => {
  const p = portalFalso();
  const { motor } = montar(p);
  await motor.sincronizar();
  p.red = false;
  for (let i = 0; i < 2; i++) assert.equal((await motor.registrar(carga())).ok, true);
  assert.equal((await motor.estado()).copia.cajas[1].saldo, 0);
  const gasto = { tipo: "caja_chica_gasto", datos: { cajaId: CHICA, cuentaId: "g", fecha: hoy, concepto: "Cloro", entregadoA: "Ana", monto: 500, desglose: [{ denominacion: 500, cantidad: 1 }] } };
  assert.equal((await motor.registrar(gasto)).error, "saldo_insuficiente");
  assert.equal((await motor.registrar(carga())).error, "saldo_insuficiente");
  assert.equal((await motor.registrar(carga({ cajaId: "", bancoId: "b", desglose: [] }))).ok, true, "del banco no toca la caja");
  await motor.apagar();
});

test("la foto sobrevive a cerrar la app, va cifrada, sube antes que su registro y se puede repetir", async () => {
  const p = portalFalso();
  const a = montar(p);
  await a.motor.sincronizar();
  p.red = false;
  const marca = Buffer.from("CONTENIDO-DE-LA-FOTO");
  assert.equal((await a.motor.registrar({ ...carga(), foto: { ...foto, bytes: new Uint8Array(marca) } })).ok, true);
  assert.equal(JSON.stringify((await a.motor.estado()).cola).includes("bytes"), false, "a la pantalla solo le llega su nombre");
  await a.motor.apagar();
  for (const sufijo of ["", "-wal"]) assert.equal(readFileSync(a.archivo + sufijo).includes(marca), false, "en el disco no se lee");

  const b = montar(p, a.archivo);
  Object.assign(p, { red: true, perderFoto: true });
  await b.motor.sincronizar();
  assert.equal((await b.motor.estado()).cuenta.pendientes, 1, "se cortó: sigue pendiente");
  p.perderFoto = false;
  await b.motor.sincronizar();
  assert.equal(p.recibidas.length, 1);
  assert.equal(p.fotos.size, 1, "la misma foto, no dos");
  assert.equal(await b.base.adjunto(p.persona, p.recibidas[0].id), null, "ya subida, no ocupa disco");
  await b.motor.apagar();
});

test("corregir conserva la foto, la cambia o la quita", async () => {
  const p = portalFalso();
  const { motor, base } = montar(p);
  await motor.sincronizar();
  p.red = false;
  await motor.registrar({ ...carga(), foto });
  const { id } = (await motor.estado()).cola[0];
  const adjunto = async () => (await motor.estado()).cola[0].datos.adjunto;
  const primera = await adjunto();
  await motor.corregir(id, { ...carga({ galones: "11" }).datos, adjunto: { sha256: "inventada" } });
  assert.deepEqual(await adjunto(), primera, "la huella no la pone el formulario");
  await motor.corregir(id, carga().datos, { ...foto, bytes: new Uint8Array([9]) });
  assert.notEqual((await adjunto()).sha256, primera.sha256);
  assert.deepEqual([...(await base.adjunto(p.persona, id))], [9]);
  await motor.corregir(id, carga().datos, null);
  assert.equal(await adjunto(), undefined);
  assert.equal(await base.adjunto(p.persona, id), null);
  await motor.apagar();
});

test("lo que se ve mal antes de guardar", async () => {
  const p = portalFalso();
  const { motor } = montar(p);
  await motor.sincronizar();
  const error = async (tipo, datos) => (await motor.registrar({ tipo, datos })).error;
  const lineas = [{ cuenta_id: "11", debe: "0.10", haber: "" }, { cuenta_id: "11", debe: "0.20", haber: "" }, { cuenta_id: "52", debe: "", haber: "0.30" }];
  const asiento = { fecha: hoy, concepto: "Ajuste", lineas };
  assert.equal(await error("asiento_borrador", { ...asiento, lineas: lineas.slice(1) }), "descuadrado");
  assert.equal(await error("asiento_borrador", { ...asiento, lineas: [{ ...lineas[0], haber: "1" }, lineas[2]] }), "linea_ambos_lados");
  assert.equal(await error("asiento_borrador", { ...asiento, fecha: "2026-01-10" }), "periodo_cerrado");
  assert.equal(await error("asiento_borrador", asiento), undefined, "0,10 + 0,20 = 0,30");
  const donacion = { tercero: "d", fondo: "fo", fecha: hoy, clase: "efectivo", moneda: "USD", monto: "10", bancoId: "b" };
  assert.equal(await error("donacion", donacion), "tasa_requerida");
  assert.equal(await error("donacion", { ...donacion, tasa: "60" }), undefined);
  assert.equal(await error("solicitud_pago", { titulo: "Luz", monto: "10", fecha: "2020-01-01" }), "fecha_pasada");
  assert.equal(await error("transferir", {}), "no_permitido");
  await motor.apagar();
});

test("con un portal que aún no conoce lo nuevo, siguen las cuatro de siempre", async () => {
  const p = Object.assign(portalFalso(), { viejo: true });
  const { motor } = montar(p);
  await motor.sincronizar();
  assert.equal((await motor.registrar(ingreso())).ok, true);
  assert.equal((await motor.registrar(carga())).error, "no_permitido");
  await motor.apagar();
});

test("cada negativa que puede dar el portal tiene su frase en los dos idiomas", async () => {
  globalThis.navigator ??= { language: "es" };
  const { idiomas } = await import("../renderer/textos.mjs");
  const claves = (o, previo = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? claves(v, `${previo}${k}.`) : [previo + k]));
  assert.deepEqual(claves(idiomas.es).sort(), claves(idiomas.en).sort());
  const fuentes = ["../../src/server/escritorio/operaciones.ts", "../../src/server/escritorio/adjuntos.ts", "../main/reglas.mjs", "../main/motor.mjs"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  const tipos = [...readFileSync(new URL("../../src/lib/combustible.ts", import.meta.url), "utf8").split("ErrorPagoCombustible =")[1].split(";")[0].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  const dichas = [...fuentes.matchAll(/(?:RechazoOperacion\(|error: |return |\? )"([a-z]+_[a-z_]+)"/g)].map((m) => m[1]).concat(tipos);
  const deEstado = ["caja_ingreso", "sin_conexion", "sin_servicio", "sin_copia", "no_encontrada", "ya_cerrada"];
  assert.deepEqual([...new Set(dichas)].filter((c) => !deEstado.includes(c) && !idiomas.es.error[c]), []);
});
