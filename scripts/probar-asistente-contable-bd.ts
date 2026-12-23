// Quien registra no aprueba, y el asistente del contable: qué puede y qué no. En una transacción que se deshace.
// Uso: npx tsx scripts/probar-asistente-contable-bd.ts
import assert from "node:assert/strict";
import type { PoolClient } from "pg";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { accionCanonica } = await import("../src/server/contabilidad/bitacora");
  const { debeAprobarOtro } = await import("../src/server/contabilidad/sesion");
  const { aplicarAsistente } = await import("../src/server/configuracion/asistente-contable");
  const { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE, puedeHacerAsistente } = await import("../src/lib/permisos-edicion");
  const { pool } = await import("../src/lib/db");
  const { fijarAccion } = await import("../src/server/contabilidad/bitacora");
  const cliente = (await pool.connect()) as PoolClient;
  const contable = ((await una(`SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'contabilidad' AND u.activo LIMIT 1`)) as unknown as { id: string }).id;

  // La bitácora acepta los nombres propios: antes rechazaba la escritura entera.
  await una(`SELECT set_config('app.usuario_id', $1, true)`, [contable]);
  await fijarAccion(cliente, "crear_tercero");
  await una(`UPDATE contabilidad.parametro SET clave = clave WHERE clave = (SELECT clave FROM contabilidad.parametro LIMIT 1)`);
  const huella = (await una(`SELECT accion, motivo FROM contabilidad.bitacora ORDER BY orden DESC LIMIT 1`)) as unknown as { accion: string; motivo: string };
  assert.deepEqual([huella.accion, huella.motivo], ["crear", "crear_tercero"]);
  assert.deepEqual(
    (["aprobar_orden_compra", "rechazar_orden_compra", "anular_comprobante_retencion", "cerrar_periodo_mensual", "pagar_nomina", "ejecutar_cierre_anual"] as const).map(accionCanonica),
    ["aprobar", "editar", "anular", "cerrar_periodo", "pagar", "crear"],
  );

  // Con otra persona que apruebe, lo propio se rechaza; si es la única, se permite.
  assert.equal(await debeAprobarOtro(contable, contable), true);
  assert.equal(await debeAprobarOtro(contable, null), false);
  await una(
    `INSERT INTO usuario_permiso (usuario_id, permiso_id, concedido)
     SELECT u.id, p.id, false FROM usuario u, permiso p WHERE p.codigo = 'contabilidad.aprobar' AND u.id <> $1
     ON CONFLICT (usuario_id, permiso_id) DO UPDATE SET concedido = false`,
    [contable],
  );
  assert.equal(await debeAprobarOtro(contable, contable), false);

  // El asistente conserva registrar, conciliar y ver; pierde lo demás y deja de contar como aprobador.
  const nuevo = ((await una(`INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zzasistente', id FROM rol WHERE nombre = 'contabilidad' RETURNING id`)) as unknown as { id: string }).id;
  assert.equal(await debeAprobarOtro(contable, contable), true);
  const negados = async () => ((await una(`SELECT count(*)::int AS n FROM usuario_permiso WHERE usuario_id = $1 AND NOT concedido`, [nuevo])) as unknown as { n: number }).n;
  await aplicarAsistente(nuevo, true, contable);
  await aplicarAsistente(nuevo, true, contable);
  assert.equal(await negados(), PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.length);
  assert.equal(await debeAprobarOtro(contable, contable), false);
  assert.equal(puedeHacerAsistente({ id: "a", rol: "owner", permisos: [] } as never, { id: nuevo, rol: "contabilidad" }), true);
  assert.equal(puedeHacerAsistente({ id: "a", rol: "owner", permisos: [] } as never, { id: nuevo, rol: "docente" }), false);
  await aplicarAsistente(nuevo, false, contable);
  assert.equal(await negados(), 0);
  assert.equal(await debeAprobarOtro(contable, contable), true, "al deshacerlo vuelve a contar como aprobador");
  // Nadie quita lo que no tiene, ni se toca a sí mismo. (La acción exige además `usuarios.administrar`.)
  assert.equal(puedeHacerAsistente({ id: "a", rol: "docente", permisos: [] } as never, { id: nuevo, rol: "contabilidad" }), false);
  assert.equal(puedeHacerAsistente({ id: nuevo, rol: "contabilidad", permisos: [] } as never, { id: nuevo, rol: "contabilidad" }), false);
});
if (!process.exitCode) console.log("✓ Asistente del contable y «quien registra no aprueba»");
