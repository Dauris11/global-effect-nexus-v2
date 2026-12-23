// El combustible lo registra contabilidad: el odómetro es opcional y el rendimiento no se inventa cuando falta.
// En una transacción que se deshace. Uso: npx tsx scripts/probar-combustible-bd.ts
import assert from "node:assert/strict";

import type { PoolClient } from "pg";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { cargasRecientes, choferesActivos, rendimientoPorMes } = await import("../src/server/transporte/combustible");
  const { claveDia } = await import("../src/lib/fechas");
  const [chofer] = await choferesActivos();

  assert.ok(chofer, "hay un chofer activo para elegir");
  await una(`UPDATE transporte_carga_combustible SET anulada_en = now() WHERE anulada_en IS NULL RETURNING id`, []);

  const carga = (galones: number, odometro: number | null) =>
    una(
      `INSERT INTO transporte_carga_combustible (chofer_id, registrado_por, fecha, galones, monto, odometro)
       VALUES ($1, $1, (now() AT TIME ZONE 'America/Santo_Domingo')::date, $2, 1000, $3) RETURNING id`,
      [chofer.id, galones, odometro],
    );
  const delMes = async () => (await rendimientoPorMes()).find((r) => r.mes === claveDia().slice(0, 7));

  await carga(10, 1000);
  await carga(10, 1200);
  assert.deepEqual([(await delMes())?.km, (await delMes())?.kmPorGalon], [200, 20]);

  await carga(5, null);
  const mes = await delMes();

  assert.deepEqual([mes?.cargas, mes?.galones, mes?.monto, mes?.km, mes?.kmPorGalon], [3, 25, 3000, 200, null]);
  assert.equal((await cargasRecientes(1)).length, 1);
  assert.equal((await cargasRecientes()).filter((c) => !c.anulada && c.registradaPor === chofer.nombre).length, 3);

  // El dinero (0228): cada origen se descuenta una sola vez y anular lo devuelve todo.
  const { origenesCombustible } = await import("../src/server/transporte/combustible");
  const { anularPago, clavePago, pagarCarga } = await import("../src/server/transporte/combustible-dinero");
  const { pool } = await import("../src/lib/db");
  const cliente = (await pool.connect()) as PoolClient;
  const contable = (await una(`SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'contabilidad' AND u.activo LIMIT 1`)) as unknown as { id: string };

  await una(`SELECT set_config('app.usuario_id', $1, true)`, [contable.id]);
  const chica = (await una(
    `UPDATE contabilidad.caja SET fondo_fijo = 5000, saldo_actual = 5000, desglose_configurado = true
      WHERE id = (SELECT id FROM contabilidad.caja WHERE tipo = 'caja_chica' AND eliminada_en IS NULL AND estado = 'activa' LIMIT 1) RETURNING id`,
  )) as unknown as { id: string };
  await una(`INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad) VALUES ($1, 1000, 'billete', 5)
             ON CONFLICT (caja_id, denominacion) DO UPDATE SET cantidad = 5`, [chica.id]);

  const origenes = await origenesCombustible();
  const de = async (tipo: string, id: string) => (await origenesCombustible()).find((o) => o.tipo === tipo && o.id === id)!;
  const pagar = async (tipo: "caja_chica" | "caja" | "banco", id: string, desglose: { denominacion: number; cantidad: number }[], monto = 2000) => {
    const cargaId = ((await carga(5, null)) as unknown as { id: string }).id;
    await pagarCarga(cliente, { cargaId, usuarioId: contable.id, origen: { tipo, id }, fecha: claveDia(), monto, concepto: "Prueba", entregadoA: chofer.nombre, ncf: null, desglose });
    return cargaId;
  };
  const enlaces = (id: string) => una(
    `SELECT c.asiento_id, c.contra_asiento_id, m.tipo, m.estado, m.cuenta_gasto_id, m.comprobante_numero, b.estado AS banco
       FROM transporte_carga_combustible c LEFT JOIN contabilidad.caja_movimiento m ON m.id = c.caja_movimiento_id
       LEFT JOIN contabilidad.movimiento_bancario b ON b.id = c.movimiento_bancario_id WHERE c.id = $1`, [id]) as Promise<Record<string, string | null>>;
  const neto = async (id: string) => Number(((await una(
    `SELECT COALESCE(sum(l.debe - l.haber), 0)::float AS n FROM transporte_carga_combustible c
       JOIN contabilidad.asiento_linea l ON l.asiento_id IN (c.asiento_id, c.contra_asiento_id)
       JOIN contabilidad.codigo_transaccion ct ON ct.cuenta_id = l.cuenta_id AND ct.codigo = 'PAS_GASTO_COMBUSTIBLE' WHERE c.id = $1`, [id])) as unknown as { n: number }).n);
  const rechaza = async (clave: string, intento: () => Promise<unknown>) => {
    await una("SAVEPOINT rechazo");
    await assert.rejects(intento, (e) => clavePago(e) === clave, clave);
    await una("ROLLBACK TO SAVEPOINT rechazo");
  };
  const dosMil = [{ denominacion: 1000, cantidad: 2 }];

  // Caja chica: salida pendiente con su cuenta y SIN asiento (lo crea la reposición; aquí sería doble).
  const c1 = await pagar("caja_chica", chica.id, dosMil);
  assert.deepEqual([(await de("caja_chica", chica.id)).saldo, (await enlaces(c1)).tipo, (await enlaces(c1)).asiento_id], [3000, "gasto", null]);
  assert.ok((await enlaces(c1)).cuenta_gasto_id && (await enlaces(c1)).comprobante_numero?.startsWith("B11"));
  await rechaza("saldo_insuficiente", () => pagar("caja_chica", chica.id, [{ denominacion: 1000, cantidad: 4 }], 4000));
  await rechaza("desglose_no_coincide", () => pagar("caja_chica", chica.id, [{ denominacion: 1000, cantidad: 1 }]));
  await rechaza("denominacion_insuficiente", () => pagar("caja_chica", chica.id, [{ denominacion: 500, cantidad: 4 }]));
  await anularPago(cliente, c1, contable.id, "prueba de anulación");
  const vuelta = await de("caja_chica", chica.id);
  assert.deepEqual([vuelta.saldo, vuelta.desglose.find((d) => d.denominacion === 1000)?.cantidad, (await enlaces(c1)).estado], [5000, 5, "anulado"]);
  await rechaza("no_encontrada", () => anularPago(cliente, c1, contable.id, "otra vez"));
  const c2 = await pagar("caja_chica", chica.id, dosMil);
  await una(`UPDATE contabilidad.caja_movimiento SET estado = 'completado' WHERE id = (SELECT caja_movimiento_id FROM transporte_carga_combustible WHERE id = $1)`, [c2]);
  await rechaza("ya_cerrada", () => anularPago(cliente, c2, contable.id, "ya repuesta"));

  // Caja general y banco: gasto asentado una vez y neto cero al anular.
  const general = origenes.find((o) => o.tipo === "caja");
  const banco = origenes.find((o) => o.tipo === "banco");
  assert.ok(general && banco, "hay caja general y banco en pesos");
  const billete = general.desglose.find((d) => d.denominacion * d.cantidad >= 2000 && 2000 % d.denominacion === 0)!;
  for (const [tipo, id, desglose] of [["caja", general.id, [{ denominacion: billete.denominacion, cantidad: 2000 / billete.denominacion }]], ["banco", banco.id, []]] as const) {
    const antes = (await de(tipo, id)).saldo;
    const c = await pagar(tipo, id, [...desglose]);
    assert.deepEqual([(await de(tipo, id)).saldo, await neto(c)], [antes - 2000, 2000], tipo);
    await una("SET CONSTRAINTS ALL IMMEDIATE");
    await una("SET CONSTRAINTS ALL DEFERRED");
    await anularPago(cliente, c, contable.id, "prueba de anulación");
    assert.deepEqual([(await de(tipo, id)).saldo, await neto(c)], [antes, 0], `${tipo} anulado`);
  }
});
if (!process.exitCode) console.log("✓ Combustible: odómetro opcional, rendimiento sin inventar, dinero descontado una vez y devuelto al anular");
