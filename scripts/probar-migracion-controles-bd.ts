// La migración de los controles contables, aplicada dos veces en una transacción que se deshace. Va aparte y corta porque
// bloquea las tablas de nómina y facturas mientras dura. Uso: npx tsx scripts/probar-migracion-controles-bd.ts <archivo.sql>
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { claveDia } from "../src/lib/fechas";
import { enPrueba } from "./base-en-transaccion";

const sql = readFileSync(process.argv[2] ?? "db/migrations/0241_controles_contables.sql", "utf8");

await enPrueba(async (una) => {
  const { pool } = await import("../src/lib/db");
  type Fila = Record<string, unknown>;
  const fila = async (q: string, v: unknown[] = []) => (await una(q, v)) as Fila;
  const falla = async (q: string, v: unknown[], motivo: RegExp) => {
    await una("SAVEPOINT f");
    await assert.rejects(una(q, v), motivo);
    await una("ROLLBACK TO SAVEPOINT f");
  };
  const yo = (await fila("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz Migración', id FROM rol WHERE nombre = 'contabilidad' RETURNING id")).id;
  const como = () => una("SELECT set_config('app.usuario_id', $1, true)", [yo]);
  await como();
  const PENDIENTES = `SELECT count(*)::int AS todos,
      count(*) FILTER (WHERE a.diferencia = 0 OR EXISTS (SELECT 1 FROM contabilidad.asiento s WHERE s.origen_id = a.id))::int AS asentados
    FROM contabilidad.arqueo a JOIN contabilidad.caja c ON c.id = a.caja_id WHERE c.tipo = 'caja' AND a.estado = 'cerrado'`;
  const antes = await fila(PENDIENTES);

  await una("SET LOCAL lock_timeout = '3s'");
  await pool.query(sql);
  await pool.query(sql);
  await como();
  const inicio = Date.now();

  const despues = await fila(PENDIENTES);
  assert.deepEqual([despues.todos, despues.asentados], [Number(antes.todos) - Number(antes.asentados), 0]);
  console.log(`✓ salen de «por aprobar» ${antes.asentados} cierres ya asentados; quedan ${despues.todos} sin asiento`);

  const NOMINA = "INSERT INTO contabilidad.nomina (codigo, anio, mes, fecha_corte, fecha_pago, estado, creado_por) VALUES ('ZZ-NOM', 2026, 12, $1, $1, $2, $3)";
  await una(NOMINA, [claveDia(), "anulada", yo]);
  await una(NOMINA, [claveDia(), "borrador", yo]);
  await falla(NOMINA, [claveDia(), "borrador", yo], /nomina_codigo_key/);
  console.log("✓ una nómina anulada libera su código, y dos vigentes no lo comparten");

  const FACTURA = `INSERT INTO contabilidad.factura_proveedor (numero, proveedor_id, ncf, fecha_emision, fecha_vencimiento, periodo_id, moneda, subtotal, concepto, fondo_id, estado, creado_por)
    SELECT contabilidad.siguiente_numero('FP'), (SELECT id FROM contabilidad.proveedor LIMIT 1), 'B0100000998', $1::date, $1::date, contabilidad.periodo_para($1::date), 'DOP', 100, 'Zz', (SELECT id FROM contabilidad.fondo LIMIT 1), 'borrador', $2 RETURNING id`;
  const anulada = (await fila(FACTURA, [claveDia(), yo])).id;
  await una("SELECT contabilidad.anular_factura($1, 'Prueba de anulación')", [anulada]);
  await una(FACTURA, [claveDia(), yo]);
  await falla(FACTURA, [claveDia(), yo], /factura_proveedor_proveedor_id_ncf_key/);
  console.log("✓ una factura anulada libera su NCF, y dos vigentes no lo comparten");

  const mes = (await fila("INSERT INTO contabilidad.periodo_contable (anio, mes, estado) VALUES (2098, 1, 'cerrado') RETURNING id")).id;
  await una("SAVEPOINT sin_cierre");
  await una("SELECT contabilidad.reabrir_periodo($1, 'Prueba de reapertura')", [mes]);
  await una("ROLLBACK TO SAVEPOINT sin_cierre");
  await una("INSERT INTO contabilidad.cierre_anual (ejercicio, fecha_cierre, total_ingresos, total_gastos, superavit_deficit, cerrado_por) VALUES (2098, $1, 0, 0, 0, $2)", [claveDia(), yo]);
  await falla("SELECT contabilidad.reabrir_periodo($1, 'Prueba de reapertura')", [mes], /ejercicio_cerrado/);
  console.log("✓ un mes se reabre, salvo si su año ya tiene cierre anual");

  const s = (await fila("INSERT INTO solicitud (tipo, titulo, estado, solicitante_id, monto) VALUES ('gasto', 'Zz gasto', 'aprobada', $1, 10) RETURNING id", [yo])).id;
  const cxp = (await fila("SELECT contabilidad.crear_cxp_desde_solicitud($1) AS id", [s])).id;
  assert.equal((await fila("SELECT fecha_emision::text AS f FROM contabilidad.cuenta_por_pagar WHERE id = $1", [cxp])).f, claveDia());
  console.log("✓ la cuenta por pagar de una solicitud lleva la fecha de La Vega");
  console.log(`· comprobaciones en ${Date.now() - inicio} ms`);
});
if (!process.exitCode) console.log("✓ Migración de controles contables en orden");
