// Acciones sobre la cuenta de otra persona: qué atiende y qué rol tiene. Llama a las acciones de verdad con una sesión
// prestada, en una transacción que se deshace. Uso: npx tsx scripts/probar-cuentas-acciones-bd.ts
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";
import { entrar, formulario } from "./dobles-de-acciones";

registerHooks({
  resolve: (nombre, contexto, seguir) =>
    nombre === "next/cache"
      ? { url: "data:text/javascript,export const revalidatePath = () => {}; export const updateTag = () => {}; export const unstable_cache = (f) => f;", format: "module", shortCircuit: true }
      : seguir(nombre, contexto),
});

const { guardarResponsabilidades, restablecerResponsabilidades } = await import("../src/server/prioridades/acciones");
const { cambiarRol, editarCuenta } = await import("../src/server/personal/acciones");

await enPrueba(async (una) => {
  const cuenta = async (rol: string) => String((await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', 'Zz', id FROM rol WHERE nombre = $1 RETURNING id", [rol])).id);
  const [admin, owner, contable, docente, estudiante] = [await cuenta("admin"), await cuenta("owner"), await cuenta("contabilidad"), await cuenta("docente"), await cuenta("estudiante")];
  const filas = async (id: string) => Number((await una("SELECT count(*)::int AS n FROM responsabilidades_personal WHERE user_id = $1", [id])).n);

  entrar(admin, "admin");
  for (const ajena of [owner, contable]) {
    assert.deepEqual(await guardarResponsabilidades(ajena, []), { ok: false, error: "no_permitido" });
    assert.deepEqual(await restablecerResponsabilidades(ajena), { ok: false, error: "no_permitido" });
    assert.equal(await filas(ajena), 0);
  }
  assert.equal((await guardarResponsabilidades(docente, [])).ok, true);
  assert.equal(await filas(docente), 1);
  assert.equal(Number((await una("SELECT count(*)::int AS n FROM audit_log WHERE entidad_id = $1 AND accion = 'cuenta.responsabilidades_cambiadas'", [docente])).n), 1);
  entrar(owner, "owner");
  assert.equal((await guardarResponsabilidades(contable, [])).ok, true);
  console.log("✓ administración no toca qué atienden owner y contabilidad; lo que cambia queda registrado");

  entrar(admin, "admin");
  const rolDe = async (id: string) => (await una("SELECT r.nombre FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1", [id])).nombre;
  assert.equal((await cambiarRol({ estado: "inicial" } as never, formulario({ id: estudiante, rol: "docente" }))).estado, "rol_invalido");
  assert.equal(await rolDe(estudiante), "estudiante");
  assert.equal((await cambiarRol({ estado: "inicial" } as never, formulario({ id: docente, rol: "habitudes" }))).estado, "ok");
  console.log("✓ el rol de la cuenta de un estudiante no se cambia desde Usuarios");

  const { estudiante: becado, usuario } = await becadoDePrueba(una, "Zz Becado");
  await una("UPDATE usuario SET auth_user_id = NULL WHERE id = $1", [usuario]);
  const nuevo = `zz-${crypto.randomUUID()}@prueba.invalid`;
  assert.equal((await editarCuenta({ estado: "inicial" } as never, formulario({ id: usuario, nombre: "Zz Becado Dos", email: nuevo, idioma: "es" }))).estado, "ok");
  assert.deepEqual(await una("SELECT nombre, email::text AS email FROM estudiante WHERE id = $1", [becado]), { nombre: "Zz Becado Dos", email: nuevo });
  console.log("✓ el correo y el nombre corregidos en Usuarios quedan también en el expediente");
});
