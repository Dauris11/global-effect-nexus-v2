// Inicio: a cada quien le sale lo que puede aprobar, y nunca lo que registró; y el reporte de transporte cuenta a quien
// seguía en la Fundación el día del viaje. Todo se deshace. Uso: npx tsx scripts/probar-inicio-aprobaciones-bd.ts
import assert from "node:assert/strict";

import type { UsuarioSesion } from "../src/lib/auth";
import type { Rol } from "../src/lib/rbac";
import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

const { proveedorAprobaciones } = await import("../src/server/prioridades/providers/aprobaciones");
const { resumenGuagua } = await import("../src/server/reportes/transporte");
const { claveDia } = await import("../src/lib/fechas");

await enPrueba(async (una) => {
  const persona = async (rol: Rol) => {
    const { id } = await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz ' || $1, id FROM rol WHERE nombre = $1 RETURNING id", [rol]);
    return { id: String(id), nombre: `Zz ${rol}`, rol, rolReal: rol } as unknown as UsuarioSesion;
  };
  const hoy = claveDia();
  const de = async (u: UsuarioSesion, dia = hoy) =>
    (await proveedorAprobaciones.getItems({ usuario: u, userId: u.id, rol: u.rol, hoy: dia, responsabilidades: new Set() })).map((i) => i.id);

  const [contable, otro, admin, docente, developer] = [await persona("contabilidad"), await persona("contabilidad"), await persona("admin"), await persona("docente"), await persona("developer")];
  await una("SELECT set_config('app.usuario_id', $1, true)", [contable.id]);

  const proveedor = String((await una("SELECT id FROM contabilidad.proveedor LIMIT 1")).id);
  const factura = String((await una(
    `INSERT INTO contabilidad.factura_proveedor (numero, fondo_id, proveedor_id, fecha_emision, fecha_vencimiento, periodo_id, moneda, tasa, subtotal, concepto, creado_por)
     SELECT 990000001, (SELECT id FROM contabilidad.fondo LIMIT 1), $1, $2::date, $2::date, p.id, 'DOP', 1, 100, 'Zz factura', $3 FROM contabilidad.periodo_contable p WHERE p.anio = extract(year FROM $2::date) AND p.mes = extract(month FROM $2::date) RETURNING id`,
    [proveedor, hoy, contable.id])).id);
  const rendicion = String((await una(
    `INSERT INTO rendicion_gasto (codigo, empleado_id, proveedor_nombre, fecha_comprobante, moneda, monto_total, concepto, comprobante_url, estado)
     VALUES ('ZZ-1', $1, 'Zz', $2, 'DOP', 50, 'Zz gasto', 'zz', 'enviada') RETURNING id`, [admin.id, hoy])).id);
  const orden = String((await una(
    `INSERT INTO contabilidad.orden_compra (numero, fondo_id, categoria_id, proveedor_id, fecha, moneda, tasa, subtotal, itbis, estado, justificacion, creado_por)
     VALUES (990000001, (SELECT id FROM contabilidad.fondo LIMIT 1), (SELECT id FROM contabilidad.categoria LIMIT 1), $1, $2, 'DOP', 1, 10, 0, 'pendiente_aprobacion', 'Zz', $3) RETURNING id`, [proveedor, hoy, contable.id])).id);

  const a = await de(otro);
  assert.ok(a.includes(`factura_por_aprobar:${factura}`) && a.includes(`orden_compra_por_aprobar:${orden}`) && a.includes(`rendicion_por_revisar:${rendicion}`));
  const propio = await de(contable);
  assert.ok(!propio.includes(`factura_por_aprobar:${factura}`) && !propio.includes(`orden_compra_por_aprobar:${orden}`));
  assert.ok(propio.includes(`rendicion_por_revisar:${rendicion}`));
  console.log("✓ facturas y órdenes le salen a otro contable, no a quien las registró");

  const deAdmin = await de(admin);
  assert.ok(!deAdmin.includes(`rendicion_por_revisar:${rendicion}`), "su propio gasto no");
  const contables = /^(factura|orden_compra|caja_chica|conciliacion|cierre_mes)/;
  for (const u of [admin, docente, developer]) assert.deepEqual((await de(u)).filter((i) => contables.test(i)), [], u.rol);
  assert.deepEqual(await de(docente), []);
  console.log("✓ nada contable a administración, docente ni developer");

  const uno = await becadoDePrueba(una, "Zz Evidencia");
  const mes = "2020-03";
  const evidencia = (estado: string, min: number) => una("INSERT INTO evidencia_servicio (estudiante_id, mes, archivo_ruta, archivo_tipo, estado, motivo, creado_en) VALUES ($1, $2, 'zz', 'image/png', $3, 'zz', now() + $4 * interval '1 minute')", [uno.estudiante, mes, estado, min]);
  await evidencia("rechazada", 0);
  assert.ok(!(await de(admin)).includes(`evidencia_servicio_por_revisar:${mes}`));
  await evidencia("pendiente", 1);
  assert.ok((await de(admin)).includes(`evidencia_servicio_por_revisar:${mes}`));
  await evidencia("aprobada", 2);
  assert.ok(!(await de(admin)).includes(`evidencia_servicio_por_revisar:${mes}`));
  console.log("✓ la evidencia sale mientras la última de cada quien está por revisar");

  const caja = String((await una("SELECT id FROM contabilidad.caja WHERE tipo = 'caja_chica' AND estado = 'activa' AND eliminada_en IS NULL AND fondo_fijo > 0 LIMIT 1")).id);
  const baja = (await una("SELECT saldo_actual < fondo_fijo * 0.25 AS si FROM contabilidad.caja WHERE id = $1", [caja])).si as unknown as boolean;
  assert.equal((await de(otro)).includes(`caja_chica_baja:${caja}`), baja);
  const abierto = await una("SELECT p.id, to_char(make_date(p.anio, p.mes, 1), 'YYYY-MM-DD') AS primero, to_char(make_date(p.anio, p.mes, 1) + interval '1 month', 'YYYY-MM-DD') AS siguiente FROM contabilidad.periodo_contable p WHERE p.estado = 'abierto' AND EXISTS (SELECT 1 FROM contabilidad.asiento a WHERE a.periodo_id = p.id AND NOT a.anulado) ORDER BY p.anio, p.mes LIMIT 1");
  assert.ok(!(await de(otro, String(abierto.primero))).includes(`cierre_mes_pendiente:${abierto.id}`), "el mes en curso no");
  assert.ok((await de(otro, String(abierto.siguiente))).includes(`cierre_mes_pendiente:${abierto.id}`));
  console.log("✓ caja chica baja y mes sin cerrar, este desde el día 1 del siguiente");

  // --- reporte de transporte: un lunes de 2020, sin viajes de verdad
  const { id: horario } = await una("SELECT id FROM transporte_horario WHERE activo LIMIT 1");
  const [p1, p2] = (await una("SELECT array_agg(p.id ORDER BY p.orden) AS ids FROM transporte_parada p JOIN transporte_horario h ON h.ruta_id = p.ruta_id WHERE h.id = $1", [horario])).ids as unknown as string[];
  for (const f of ["2020-03-02", "2020-03-16"]) await una("INSERT INTO transporte_viaje (horario_id, fecha, estado, chofer_id) VALUES ($1, $2, 'completado', $3)", [horario, f, docente.id]);
  const inscribir = (e: string) => una("INSERT INTO transporte_inscripcion_recurrente (estudiante_id, horario_id, dia_semana, parada_abordaje_id, parada_destino_id, creado_en) VALUES ($1, $2, 1, $3, $4, '2020-01-01')", [e, horario, p1, p2]);
  const salir = async (e: string, fecha: string | null) => {
    await una("UPDATE estudiante SET estado = 'retirado' WHERE id = $1", [e]);
    if (fecha) await una("INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, motivo, fecha_efectiva) VALUES ($1, 'activo', 'retirado', 'zz', $2)", [e, fecha]);
  };
  const cuenta = async (desde: string, hasta: string) => (await resumenGuagua({ desde, hasta } as Parameters<typeof resumenGuagua>[0])).pasajeros;
  const [sigue, salio, sinHistorial] = [await becadoDePrueba(una, "Zz A"), await becadoDePrueba(una, "Zz B"), await becadoDePrueba(una, "Zz C")];
  for (const e of [sigue, salio, sinHistorial]) await inscribir(e.estudiante);
  assert.deepEqual([await cuenta("2020-03-01", "2020-03-10"), await cuenta("2020-03-10", "2020-03-31")], [3, 3]);
  await salir(salio.estudiante, "2020-03-09");
  await salir(sinHistorial.estudiante, null);
  assert.deepEqual([await cuenta("2020-03-01", "2020-03-10"), await cuenta("2020-03-10", "2020-03-31")], [2, 1]);
  console.log("✓ transporte: quien salió cuenta en los viajes de antes y no en los de después");
});
