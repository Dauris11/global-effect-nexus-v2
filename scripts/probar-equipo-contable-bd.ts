// El contable elige los accesos de su ayudante. Contra la base, en una transacción que se deshace; no crea identidades.
// Uso: npx tsx scripts/probar-equipo-contable-bd.ts
import assert from "node:assert/strict";

import { enPrueba } from "./base-en-transaccion";

await enPrueba(async (una) => {
  const { pool } = await import("../src/lib/db");
  const { fijarAccesos } = await import("../src/server/contabilidad/equipo/accesos");
  const { equipoContable } = await import("../src/server/contabilidad/equipo/consultas");
  const { usuarioSesionDe } = await import("../src/server/prioridades/suplantar");
  const { usuarioTienePermiso } = await import("../src/lib/rbac");
  const { esContablePleno } = await import("../src/lib/equipo-contable");

  const crear = async (nombre: string) =>
    (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $1, id FROM rol WHERE nombre = 'contabilidad' RETURNING id", [nombre])).id as unknown as string;
  const [pleno, ayudante] = [await crear("Zz Pleno"), await crear("Zz Ayudante")];
  const cliente = await pool.connect();

  await fijarAccesos(cliente, ayudante, ["contabilidad.leer", "contabilidad.registrar", "contabilidad.aprobar"], pleno);
  let sesion = (await usuarioSesionDe(ayudante))!;
  assert.equal(usuarioTienePermiso(sesion, "contabilidad.registrar"), true);
  assert.equal(usuarioTienePermiso(sesion, "contabilidad.aprobar"), true, "se le puede dejar aprobar");
  for (const p of ["contabilidad.nomina", "contabilidad.conciliar", "contabilidad.configurar", "expedientes.costos.leer"] as const) assert.equal(usuarioTienePermiso(sesion, p), false, p);
  assert.equal(esContablePleno(sesion), false);
  assert.equal(esContablePleno((await usuarioSesionDe(pleno))!), true);
  console.log("✓ el ayudante queda exactamente con lo elegido y el pleno con todo");

  const [m] = await equipoContable(ayudante);
  assert.deepEqual([...m.accesos].sort(), ["contabilidad.aprobar", "contabilidad.leer", "contabilidad.registrar"]);
  assert.equal(m.limitado, true);
  assert.equal((await equipoContable(pleno))[0].limitado, false);
  console.log("✓ la lista muestra los accesos efectivos");

  await fijarAccesos(cliente, ayudante, ["contabilidad.leer"], pleno);
  sesion = (await usuarioSesionDe(ayudante))!;
  assert.equal(usuarioTienePermiso(sesion, "contabilidad.registrar"), false);
  assert.equal(usuarioTienePermiso(sesion, "contabilidad.leer"), true);
  console.log("✓ cambiar los accesos reemplaza los anteriores");

  const borra = await una("SELECT confdeltype FROM pg_constraint WHERE conrelid = 'usuario_permiso'::regclass AND contype = 'f' AND confrelid = 'usuario'::regclass AND conkey = (SELECT array_agg(attnum) FROM pg_attribute WHERE attrelid = 'usuario_permiso'::regclass AND attname = 'usuario_id')");
  assert.equal(borra.confdeltype, "c", "si falla la identidad, borrar la cuenta se lleva sus accesos");
  console.log("✓ deshacer un alta fallida no deja accesos sueltos");
});
