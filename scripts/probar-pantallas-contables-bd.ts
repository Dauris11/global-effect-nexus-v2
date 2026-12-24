// Las seis pantallas contables que volvieron al menú (23 dic 2026) guardan de verdad: llama a sus acciones con una
// sesión prestada, en una transacción que se deshace. Uso: npx tsx scripts/probar-pantallas-contables-bd.ts
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

import { enPrueba } from "./base-en-transaccion";

type Fila = Record<string, never>;

// Fuera de una petición no hay cabeceras, caché ni sesión de Supabase: se sustituyen por lo mínimo.
const DOBLES: Record<string, string> = {
  "next/cache": "export const revalidatePath = () => {}; export const revalidateTag = () => {}; export const unstable_cache = (f) => f;",
  "next/headers": "export const headers = async () => new Headers(); export const cookies = async () => ({ get: () => undefined, getAll: () => [] });",
  "next-intl/server": "export const getTranslations = async () => (clave) => clave; export const getLocale = async () => 'es';",
  "@/lib/auth": "export const requerirUsuario = async () => globalThis.__sesion; export const requerirPermiso = async () => globalThis.__sesion; export const requerirRol = requerirUsuario;",
};
registerHooks({
  resolve: (nombre, contexto, seguir) =>
    DOBLES[nombre] || nombre.endsWith("/lib/auth")
      ? { url: `data:text/javascript,${encodeURIComponent(DOBLES[nombre] ?? DOBLES["@/lib/auth"])}`, format: "module", shortCircuit: true }
      : seguir(nombre, contexto),
});

await enPrueba(async (una) => {
  const { claveDia } = await import("../src/lib/fechas");
  const terceros = await import("../src/server/contabilidad/terceros/acciones");
  const donaciones = await import("../src/server/contabilidad/donaciones/acciones");
  const compras = await import("../src/server/contabilidad/compras/acciones");
  const retenciones = await import("../src/server/contabilidad/retenciones/acciones");
  const activos = await import("../src/server/contabilidad/activos-fijos/acciones");
  const hoy = claveDia();
  const id = async (sql: string, v: unknown[] = []) => String(((await una(sql, v)) as Fila | undefined)?.id ?? assert.fail(`sin datos: ${sql}`));
  const cuenta = (rol: string) => id(`SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = $1 AND u.activo LIMIT 1`, [rol]);
  const entrar = async (rol: string) => {
    const usuario = await cuenta(rol);
    Object.assign(globalThis, { __sesion: { id: usuario, realId: usuario, rol, rolReal: rol, authUserId: null } });
  };
  const bien = <T extends { ok: boolean; error?: string }>(nombre: string, r: T) => {
    console.log(`${r.ok ? "✓" : "✗"} ${nombre}${r.ok ? "" : `: ${r.error}`}`);
    if (!r.ok) process.exitCode = 1;
    return (r as unknown as { id: string }).id;
  };
  const mal = (nombre: string, r: { ok: boolean; error?: string }) => {
    assert.equal(r.ok, false, nombre);
    console.log(`✓ ${nombre} avisa: ${r.error}`);
  };

  await entrar("estudiante");
  mal("anular una retención siendo estudiante", await retenciones.anularComprobanteRetencion("00000000-0000-0000-0000-000000000000", "prueba de permiso"));

  await entrar("contabilidad");
  const fondoId = await id(`SELECT id FROM contabilidad.fondo LIMIT 1`);
  const tercero = bien("crear tercero", await terceros.crearTercero({ tipoPersona: "fisica", tipoId: "pasaporte", identificacion: "ZZPRUEBA1", nombreRazonSocial: "Zz Prueba", esDonante: true }));
  bien("debida diligencia", await terceros.registrarDebidaDiligencia({ terceroId: tercero, origenFondosDeclarado: "Salario", verificacionPep: true, verificacionListas: true, resultado: "aprobado" }));

  const banco = await id(`SELECT id FROM contabilidad.cuenta_bancaria WHERE cuenta_contable_id IS NOT NULL LIMIT 1`);
  const donacion = { terceroId: tercero, fecha: hoy, tratamiento: "exento" as const, moneda: "DOP" as const, monto: 1000, fondoId };
  const efectivo = bien("donación en efectivo", await donaciones.registrarDonacion({ ...donacion, clase: "efectivo", cuentaBancariaId: banco }));
  if (efectivo) {
    const a = (await una(`SELECT sum(l.debe)::float8 AS debe, sum(l.haber)::float8 AS haber FROM contabilidad.donacion d JOIN contabilidad.asiento_linea l ON l.asiento_id = d.asiento_id WHERE d.id = $1`, [efectivo])) as Fila;
    assert.deepEqual([a.debe, a.haber], [1000, 1000]);
  }
  const antes = (await una(`SELECT count(*)::int AS n FROM contabilidad.asiento`)) as Fila;
  mal("donación en especie sin cuenta", await donaciones.registrarDonacion({ ...donacion, clase: "especie", descripcionEspecie: "Sillas" }));

  const promesa = bien("promesa con cuotas", await donaciones.crearPromesaDonacion({ terceroId: tercero, montoTotal: 100, moneda: "DOP", frecuencia: "mensual", cuotasCantidad: 3, fechaInicio: "2027-01-31", fondoId }));
  if (promesa) {
    const c = (await una(`SELECT sum(monto)::float8 AS total, array_agg(fecha_vencimiento::text ORDER BY numero_cuota) AS fechas FROM contabilidad.promesa_cuota WHERE promesa_id = $1`, [promesa])) as Fila;
    assert.deepEqual([c.total, c.fechas], [100, ["2027-01-31", "2027-02-28", "2027-03-31"]]);
  }

  const proveedor = await id(`SELECT id FROM contabilidad.proveedor WHERE estado = 'activo' LIMIT 1`);
  const orden = bien("orden de compra", await compras.crearOrdenCompra({
    proveedorId: proveedor, fecha: hoy, moneda: "DOP", fondoId, categoriaId: await id(`SELECT id FROM contabilidad.categoria LIMIT 1`),
    lineas: [{ descripcion: "Papel", cantidad: 2, precioUnitario: 100 }],
  }));
  mal("aprobar la propia orden", await compras.aprobarOrdenCompra(orden));
  await entrar("owner");
  bien("aprobar la orden otra persona", await compras.aprobarOrdenCompra(orden));
  await entrar("contabilidad");

  // Una factura con retención: hoy no hay ninguna, así que se le pone a una existente dentro de la transacción.
  await una("SAVEPOINT factura");
  const factura = (await una(`UPDATE contabilidad.factura_proveedor SET retencion_isr = 1 WHERE id = (SELECT id FROM contabilidad.factura_proveedor WHERE subtotal > 1 LIMIT 1) RETURNING id`).catch((e: Error) => {
    console.log(`· constancia de retención: no se pudo preparar una factura (${e.message})`);
    return null;
  })) as Fila | null;
  if (factura) {
    const constancia = bien("constancia de retención", await retenciones.emitirComprobanteRetencion({ facturaId: String(factura.id), fechaEmision: hoy }));
    mal("segunda constancia de la misma factura", await retenciones.emitirComprobanteRetencion({ facturaId: String(factura.id), fechaEmision: hoy }));
    bien("anular la constancia", await retenciones.anularComprobanteRetencion(constancia, "Prueba de anulación"));
    mal("anular dos veces la misma constancia", await retenciones.anularComprobanteRetencion(constancia, "Otro motivo"));
    bien("constancia nueva tras anular", await retenciones.emitirComprobanteRetencion({ facturaId: String(factura.id), fechaEmision: hoy }));
  } else await una("ROLLBACK TO SAVEPOINT factura");

  const activo = await activos.crearActivoFijo({
    codigo: "ZZ-1", nombre: "Zz equipo", categoria_id: await id(`SELECT id FROM contabilidad.activo_categoria LIMIT 1`),
    centro_costo_id: await id(`SELECT id FROM contabilidad.centro_costo LIMIT 1`), fecha_adquisicion: hoy, costo_adquisicion: 48000,
  });
  assert.ok(activo.id);
  console.log("✓ activo fijo");
  const [anio, mes] = hoy.split("-").map(Number);
  mal("depreciación sin cuentas", await activos.ejecutarDepreciacionMensual(anio, mes, hoy));

  const despues = (await una(`SELECT count(*)::int AS n FROM contabilidad.asiento`)) as Fila;
  assert.equal(despues.n, antes.n, "lo rechazado no deja asientos a medias");
  const intacto = (await una(`SELECT meses_depreciados AS n FROM contabilidad.activo_fijo WHERE id = $1`, [activo.id])) as Fila;
  assert.equal(Number(intacto.n), 0);
});
if (!process.exitCode) console.log("✓ Pantallas contables: guardan, y lo que no puede guardarse lo dice");
