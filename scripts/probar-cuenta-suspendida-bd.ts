// Una cuenta suspendida desde Usuarios no se levanta al reactivar el expediente; una apagada al salir, sí.
// Todo en una transacción que se deshace. Uso: npx tsx scripts/probar-cuenta-suspendida-bd.ts
import assert from "node:assert/strict";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

const { enTransaccion } = await import("../src/lib/db");
const { desactivarCuentaDelEstudiante, recuperarCuentaDelEstudiante } = await import("../src/server/expedientes/cuenta-estudiante");

await enPrueba(async (una) => {
  for (const suspender of [false, true]) {
    const { usuario, estudiante } = await becadoDePrueba(una, "Zz Cuenta");
    await una("UPDATE estudiante e SET email = u.email FROM usuario u WHERE u.id = e.usuario_id AND e.id = $1", [estudiante]);
    await enTransaccion((c) => desactivarCuentaDelEstudiante(c, estudiante));
    await una("UPDATE estudiante SET usuario_id = NULL WHERE id = $1", [estudiante]);
    if (suspender) await una("UPDATE usuario SET suspendido_en = now() WHERE id = $1", [usuario]);

    const r = await enTransaccion((c) => recuperarCuentaDelEstudiante(c, estudiante));
    const cuenta = await una("SELECT u.activo, e.usuario_id = u.id AS enlazada FROM usuario u, estudiante e WHERE u.id = $1 AND e.id = $2", [usuario, estudiante]);

    assert.deepEqual({ ...cuenta }, { activo: !suspender, enlazada: true });
    assert.equal(r.suspendida, suspender);
    console.log(suspender ? "✓ la suspendida se enlaza, sigue suspendida y se dice" : "✓ la apagada al salir vuelve a entrar");
  }
});
