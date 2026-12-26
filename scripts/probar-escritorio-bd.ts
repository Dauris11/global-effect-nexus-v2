// Sincronización de la app de Windows. Contra la base, en una transacción que se deshace (incluye la migración 0238).
// Uso: npx tsx scripts/probar-escritorio-bd.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { pool } = await import("../src/lib/db");
  await pool.query(readFileSync("db/migrations/0238_app_de_escritorio.sql", "utf8"));
  const { aplicarOperacion } = await import("../src/server/escritorio/operaciones");
  const { accesoEscritorio } = await import("../src/server/escritorio/acceso");
  const { copiaDeTrabajo } = await import("../src/server/escritorio/copia");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { claveDia } = await import("../src/lib/fechas");
  type Fila = Record<string, never>;

  const crear = async (rol: string) => {
    const { id } = await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Escritorio', id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
    const s = (await usuarioSesionDe(id))!;
    return { ...s, realId: s.id, rolReal: s.rol };
  };
  const yo = await crear("contabilidad");
  const otra = await crear("contabilidad");
  const admin = await crear("admin");
  const contexto = { usuarioId: yo.id };
  const equipo = randomUUID();
  const hoy = claveDia();
  const n = async (sql: string, v: unknown[] = []) => Number((await una(sql, v) as Fila & { n: number }).n);

  // --- acceso
  const cab = (id: string) => new Headers({ "x-equipo": id, "x-equipo-nombre": encodeURIComponent("PC de Contabilidad ñ") });
  assert.deepEqual(await accesoEscritorio(null, cab(equipo)), { error: "sin_sesion" });
  assert.deepEqual(await accesoEscritorio(admin, cab(equipo)), { error: "sin_permiso" });
  assert.deepEqual(await accesoEscritorio(yo, new Headers()), { error: "equipo_invalido" });
  assert.deepEqual(await accesoEscritorio({ ...yo, realId: otra.id }, cab(equipo)), { error: "ver_como" });
  assert.ok("usuario" in (await accesoEscritorio(yo, cab(equipo))));
  assert.ok("usuario" in (await accesoEscritorio(otra, cab(equipo))));
  await una("UPDATE dispositivo_escritorio SET revocado_en = now() WHERE id = $1 AND usuario_id = $2", [equipo, otra.id]);
  assert.deepEqual(await accesoEscritorio(otra, cab(equipo)), { error: "equipo_retirado" });
  assert.ok("usuario" in (await accesoEscritorio(yo, cab(equipo))), "retirar a una no quita a la otra");
  console.log("✓ solo entra quien ve contabilidad, sin suplantar y desde un equipo no retirado");

  // --- copia
  const { copia, version } = await copiaDeTrabajo(yo);
  assert.equal((await copiaDeTrabajo(yo)).version, version, "sin cambios, la misma versión");
  assert.ok(copia.cuentas.ingreso.length && copia.cuentas.egreso.length && copia.proveedores.length, "hay catálogos");
  assert.ok(!/nomina|salario|cuenta_bancaria|numero_cuenta/i.test(JSON.stringify(Object.keys(copia))));
  const caja = (copia.cajas as unknown as { id: string; tipo: string; moneda: string; saldo: number; abierta: boolean }[]).find((c) => c.tipo === "caja" && c.moneda === "DOP" && c.abierta)!;
  console.log("✓ la copia trae lo necesario y no cambia de versión si nada cambió");

  // --- registrar
  const op = (tipo: string, datos: object, id = randomUUID()) => ({ id, tipo, registradaEn: new Date().toISOString(), datos });
  const enviar = (o: object, u = yo) => aplicarOperacion(u, { usuarioId: u.id }, equipo, o);
  const saldo = () => n("SELECT saldo_actual::float8 AS n FROM contabilidad.caja WHERE id = $1", [caja.id]);
  const antes = await saldo();
  const ingreso = op("caja_ingreso", { cajaId: caja.id, cuentaId: copia.cuentas.ingreso[0].id, concepto: "Prueba sin internet", monto: 1500, fecha: hoy, desglose: [{ denominacion: 1000, cantidad: 1 }, { denominacion: 500, cantidad: 1 }] });
  const r1 = await enviar(ingreso);
  assert.equal(r1.estado, "aplicada", JSON.stringify(r1));
  const r2 = await enviar(ingreso);
  assert.deepEqual(r2, r1, "el reintento devuelve lo mismo");
  const idMov = r1.estado === "aplicada" ? r1.resultado.id : "";
  assert.equal(await saldo(), antes + 1500);
  assert.equal(await n("SELECT count(*) AS n FROM contabilidad.asiento WHERE origen_tabla = 'caja_movimiento' AND origen_id = $1", [idMov]), 1);
  assert.equal(await n("SELECT count(*) AS n FROM contabilidad.caja_movimiento WHERE creado_por = $1", [yo.id]), 1);
  console.log("✓ enviarla dos veces deja un solo movimiento y un solo asiento");

  const r3 = await enviar({ ...ingreso, datos: { ...ingreso.datos, monto: 9 } });
  assert.ok(r3.estado === "aplicada" && r3.distinta, "avisa que ya había subido con otros datos");
  assert.deepEqual(await enviar(ingreso, otra), { id: ingreso.id, estado: "rechazada", error: "no_permitido" });
  console.log("✓ corregir algo ya subido avisa, y nadie toma la operación de otra persona");

  // --- rechazos que no dejan rastro
  const total = () => n("SELECT count(*) AS n FROM sync_operacion");
  const subidas = await total();
  const egreso = { cajaId: caja.id, cuentaId: copia.cuentas.egreso[0].id, concepto: "Prueba", fecha: hoy };
  const rechazo = async (o: object, error: string) => assert.deepEqual(await enviar(o), { id: (o as { id: string }).id, estado: "rechazada", error });
  await rechazo(op("caja_egreso", { ...egreso, monto: 90_000_000, desglose: [{ denominacion: 2000, cantidad: 45000 }] }), "saldo_insuficiente");
  await rechazo(op("caja_egreso", { ...egreso, monto: 100, desglose: [] }), "desglose_no_coincide");
  await rechazo(op("caja_ingreso", { ...ingreso.datos, cuentaId: randomUUID() }), "cuenta_no_permitida");
  await rechazo(op("aprobar_todo", {}), "datos_invalidos");
  await una("SELECT contabilidad.periodo_para($1::date)", ["2020-01-15"]);
  await una("SELECT set_config('app.usuario_id', $1, true)", [yo.id]);
  await una("UPDATE contabilidad.periodo_contable SET estado = 'cerrado' WHERE anio = 2020 AND mes = 1");
  const cerrado = op("caja_ingreso", { ...ingreso.datos, fecha: "2020-01-15" });
  await rechazo(cerrado, "periodo_cerrado");
  assert.equal(await total(), subidas, "lo rechazado no se marca como subido");
  const corregida = await enviar({ ...cerrado, datos: { ...cerrado.datos, fecha: hoy } });
  assert.ok(corregida.estado === "aplicada" && !corregida.distinta, "corregida, sube con su mismo identificador");
  console.log("✓ lo que la regla no permite vuelve con su motivo y se puede corregir");

  // --- egreso y gasto de caja chica que sí pasan
  const saldoPrevio = await saldo();
  const salida = await enviar(op("caja_egreso", { ...egreso, monto: 1000, desglose: [{ denominacion: 1000, cantidad: 1 }] }));
  assert.equal(salida.estado, "aplicada", JSON.stringify(salida));
  assert.equal(await saldo(), saldoPrevio - 1000);
  const cuadre = await una("SELECT sum(l.debe)::float8 AS debe, sum(l.haber)::float8 AS haber FROM contabilidad.asiento a JOIN contabilidad.asiento_linea l ON l.asiento_id = a.id WHERE a.origen_tabla = 'caja_movimiento' AND a.origen_id = $1", [salida.estado === "aplicada" ? salida.resultado.id : ""]) as unknown as { debe: number; haber: number };
  assert.deepEqual(cuadre, { debe: 1000, haber: 1000 });
  const chica = (await una("UPDATE contabilidad.caja SET saldo_actual = 1000, desglose_configurado = true WHERE id = (SELECT id FROM contabilidad.caja WHERE tipo = 'caja_chica' AND estado = 'activa' AND eliminada_en IS NULL LIMIT 1) RETURNING id")).id as unknown as string;
  await una("INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad) VALUES ($1, 500, 'billete', 2) ON CONFLICT (caja_id, denominacion) DO UPDATE SET cantidad = 2", [chica]);
  const gasto = await enviar(op("caja_chica_gasto", { cajaId: chica, cuentaId: copia.cuentas.gastoCaja[0]?.id ?? "", fecha: hoy, concepto: "Cloro", entregadoA: "Ana", comprobante: "F-1", monto: 500, desglose: [{ denominacion: 500, cantidad: 1 }] }));
  assert.equal(gasto.estado, "aplicada", JSON.stringify(gasto));
  assert.equal(await n("SELECT saldo_actual::float8 AS n FROM contabilidad.caja WHERE id = $1", [chica]), 500);
  assert.equal(await n("SELECT cantidad AS n FROM contabilidad.caja_desglose WHERE caja_id = $1 AND denominacion = 500", [chica]), 1);
  console.log("✓ egreso con asiento cuadrado y gasto de caja chica descuentan saldo y billetes");

  const sinRegistrar = { ...yo, excepciones: [{ permiso: "contabilidad.registrar" as const, concedido: false }] };
  const retirado = await enviar(op("caja_ingreso", ingreso.datos), sinRegistrar as typeof yo);
  assert.equal(retirado.estado === "rechazada" && retirado.error, "no_permitido");
  console.log("✓ si le quitaron el permiso mientras estaba sin internet, no sube");

  // --- factura
  const factura = { proveedor: (copia.proveedores[0] as unknown as { id: string }).id, fecha_emision: hoy, fecha_vencimiento: hoy, moneda: "DOP", subtotal: "1000", itbis: "", cuenta_gasto_id: copia.cuentas.gastoFactura[0].id, concepto: "Factura sin internet", aprobar_despues: "1", ncf: "B0199999991" };
  const f1 = await enviar(op("factura_borrador", factura));
  assert.equal(f1.estado, "aplicada", JSON.stringify(f1));
  const guardada = (await una("SELECT estado::text, itbis::float8 AS itbis, creado_por FROM contabilidad.factura_proveedor WHERE id = $1", [f1.estado === "aplicada" ? f1.resultado.id : ""])) as unknown as { estado: string; itbis: number };
  assert.equal(guardada.estado, "borrador", "desde la PC nunca se aprueba");
  assert.equal(guardada.itbis, 180);
  await rechazo(op("factura_borrador", factura), "factura_duplicada");
  console.log("✓ la factura entra como borrador, con el ITBIS del servidor, y la repetida se avisa");
});
