// El grupo es el ciclo de la Academia: no se acepta uno posterior al actual, y el servicio vence a fin de mes si nadie
// puso otra fecha. En una transacción que se deshace. Uso: npx tsx scripts/probar-grupos-bd.ts
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

import { becadoDePrueba, enPrueba } from "./base-en-transaccion";

const DOBLES: Record<string, string> = {
  "next/cache": "export const revalidatePath = () => {}; export const unstable_cache = (f) => f;",
  "next/headers": "export const headers = async () => new Headers(); export const cookies = async () => ({ get: () => undefined, getAll: () => [] });",
  "@/lib/auth": "export const requerirUsuario = async () => globalThis.__sesion; export const requerirBeneficiosBeca = requerirUsuario; export const requerirPermiso = requerirUsuario;",
};
registerHooks({
  resolve: (n, c, seguir) => {
    const doble = DOBLES[n.endsWith("/lib/auth") ? "@/lib/auth" : n];
    return doble ? { url: `data:text/javascript,${encodeURIComponent(doble)}`, format: "module", shortCircuit: true } : seguir(n, c);
  },
});

await enPrueba(async (una) => {
  const { guardarGrupos } = await import("../src/server/bienestar/excusas-acciones");
  const { becadosConGrupo, planillaDelMes } = await import("../src/server/bienestar/consultas");
  const { fechasDelMes } = await import("../src/server/bienestar/evidencias");
  const id = String((await una("SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE r.nombre = 'admin' AND u.activo LIMIT 1")).id);
  Object.assign(globalThis, { __sesion: { id, realId: id, rol: "admin", rolReal: "admin" } });

  const { estudiante } = await becadoDePrueba(una);
  const poner = async (valor: string) => {
    const datos = new FormData();
    datos.set(`grupo:${estudiante}`, valor);
    return (await guardarGrupos({ estado: "inicial" }, datos)).estado;
  };
  const suyo = async () => (await becadosConGrupo()).find((b) => b.id === estudiante)?.grupo;

  assert.equal(await poner("9"), "ok");
  assert.equal(await suyo(), 9);
  assert.equal(await poner("11"), "invalido");
  assert.equal(await suyo(), 9);

  await una("UPDATE estudiante SET estado = 'academia_liderazgo' WHERE id = $1", [estudiante]);
  assert.equal(await suyo(), 9);
  await una("UPDATE estudiante SET estado = 'graduado' WHERE id = $1", [estudiante]);
  assert.equal(await suyo(), undefined);
  assert.equal((await una("SELECT grupo::int AS g FROM estudiante WHERE id = $1", [estudiante])).g, 9);
  assert.equal((await planillaDelMes("2026-12", estudiante)).length, 0);

  assert.equal((await fechasDelMes("2028-02"))?.servicio_limite, "2028-02-29");
  await una("INSERT INTO servicio_mensual_fecha (mes, servicio_limite) VALUES ('2028-02', '2028-02-20')");
  assert.equal((await fechasDelMes("2028-02"))?.servicio_limite, "2028-02-20");
});
if (!process.exitCode) console.log("✓ Grupos y fin de mes: se guardan, no pasan del actual y el graduado conserva el suyo");
