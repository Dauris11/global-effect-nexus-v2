// Reportes de Solicitudes e Inventario, en una transacción que se deshace.
// Uso: npx tsx scripts/probar-reportes-administracion-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const s = await import("../src/server/reportes/solicitudes");
  const i = await import("../src/server/reportes/inventario");
  const { claveDia } = await import("../src/lib/fechas");

  // Un mes lejano, sin datos reales, para que las cuentas sean exactas.
  const p = { desde: "2031-03-01", hasta: "2031-04-01" };
  const pide = (await una("SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'docente' LIMIT 1")).id;
  const antes = (await s.solicitudesEnEspera()).length;
  const nueva = (estado: string, creada: string, resuelta: string | null) =>
    una("INSERT INTO solicitud (tipo, estado, titulo, solicitante_id, created_at, resuelta_en) VALUES ('OTRO', $1, 'Zz prueba', $2, $3::timestamptz, $4::timestamptz)", [estado, pide, creada, resuelta]);

  await nueva("completada", "2031-03-05T12:00:00Z", "2031-03-07T12:00:00Z");
  await nueva("rechazada", "2031-03-05T12:00:00Z", "2031-03-09T12:00:00Z");
  await nueva("cancelada", "2031-03-05T12:00:00Z", "2031-03-25T12:00:00Z");
  await nueva("enviada", "2031-03-06T12:00:00Z", null);
  await nueva("completada", "2031-04-01T02:00:00Z", "2031-04-01T03:00:00Z"); // en La Vega todavía es 31 de marzo
  await nueva("completada", "2031-03-10T12:00:00Z", "2031-03-01T12:00:00Z"); // fecha de cierre imposible: cuenta, pero no baja el promedio
  await nueva("enviada", "2031-04-01T05:00:00Z", null); // ya es abril: fuera del período

  const r = await s.resumenSolicitudes(p);
  assert.deepEqual([r.recibidas, r.abiertas, r.rechazadas, r.canceladas, r.dias], [6, 1, 1, 1, 2], "días: (2 + 4 + 0) / 3; ni la abierta ni la cancelada cuentan");
  assert.equal((await s.solicitudesPorTipo(p)).reduce((n, x) => n + x.recibidas, 0), 6);
  assert.equal((await s.solicitudesPorEstado(p)).reduce((n, x) => n + x.total, 0), 6);
  assert.deepEqual(await s.solicitudesPorRol(p), [{ rol: "docente", total: 6 }]);
  assert.equal((await s.solicitudesEnEspera()).length, antes + 2, "la espera no depende del período");
  assert.deepEqual(await s.resumenSolicitudes({ desde: "2040-01-01", hasta: "2040-02-01" }), { recibidas: 0, abiertas: 0, rechazadas: 0, canceladas: 0, dias: null });

  const base = await i.resumenInventario();
  const equipo = (codigo: string, estado: string, vuelve: string | null, valor: number) =>
    una("INSERT INTO inventario_activo (codigo, nombre, categoria, ubicacion, estado, codigo_qr, valor_estimado, fecha_devolucion) VALUES ($1, 'Zz prueba', 'otros', 'Zz sitio', $2, $5, $3, $4::date)", [codigo, estado, valor, vuelve, codigo]);

  await equipo("ZZ-1", "prestado", "2020-01-01", 100);
  await equipo("ZZ-2", "mantenimiento", claveDia(), 50);
  await equipo("ZZ-3", "prestado", null, 25);
  await equipo("ZZ-4", "baja", null, 1000);

  const d = await i.resumenInventario();
  assert.deepEqual([d.equipos - base.equipos, d.prestados - base.prestados, d.mantenimiento - base.mantenimiento, d.vencidos - base.vencidos, d.bajas - base.bajas, d.valor - base.valor], [3, 2, 1, 1, 1, 175], "lo dado de baja no suma valor; hoy todavía no está vencido");
  assert.equal(d.equipos, d.operativos + d.prestados + d.mantenimiento);
  for (const grupo of [await i.inventarioPorCategoria(), await i.inventarioPorUbicacion(), await i.inventarioPorCustodio()]) {
    assert.equal(grupo.reduce((n, g) => n + g.equipos, 0), d.equipos, "cada reparto suma el total");
    assert.equal(Math.round(grupo.reduce((n, g) => n + g.valor, 0)), Math.round(d.valor));
  }
  const fuera = await i.equiposFuera();
  assert.equal(fuera.length, d.prestados + d.mantenimiento);
  assert.equal(fuera[0].codigo, "ZZ-1", "primero lo vencido");
  assert.equal(fuera.at(-1)!.devolucion, null, "al final lo que no tiene fecha");
  console.log("✓ reportes de Solicitudes e Inventario: las cuentas cuadran, nada guardado");
});
