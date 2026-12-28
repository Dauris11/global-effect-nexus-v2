// Lo que una acción de servidor necesita fuera de Next: una sesión prestada, sin caché que refrescar y sin red. Se
// importa ANTES que la acción. Todo `fetch` queda anotado en `red` y contesta lo que diga `responder`: deshacer la
// transacción no deshace Storage, el servidor de video ni las identidades.
import { registerHooks } from "node:module";

import { esRolTotal, usuarioTienePermiso, type Permiso, type Rol, type UsuarioConPermisos } from "../src/lib/rbac";

const DOBLES: Record<string, string> = {
  // Next lo resuelve por su cuenta; fuera de Next no existe.
  "server-only": "export {};",
  "next/server": "export const after = () => {}; export const NextResponse = Response;",
  "next/cache": "export const revalidatePath = () => {}; export const revalidateTag = () => {}; export const updateTag = () => {}; export const refresh = () => {}; export const unstable_cache = (f) => f;",
  "next/headers": "export const headers = async () => new Headers(); export const cookies = async () => ({ get: (n) => globalThis.__galletas?.[n] && { value: globalThis.__galletas[n] }, set: () => {} });",
  "next-intl/server": "export const getTranslations = async () => (clave, datos) => [clave, ...Object.values(datos ?? {})].join(' · '); export const getLocale = async () => 'es';",
  auth: "const s = async () => globalThis.__sesion; const p = async (permiso) => { if (!globalThis.__puede(permiso)) throw new Error('sin permiso: ' + permiso); return s(); }; const r = async (roles) => { if (!globalThis.__esDe(roles)) throw new Error('sin el rol: ' + roles); return s(); }; const b = async () => { await r(['estudiante']); return p('beca.beneficios'); }; export { p as requerirPermiso, s as requerirUsuario, r as requerirRol, b as requerirBeneficiosBeca, s as usuarioVerificado, s as obtenerUsuarioActual };",
};

registerHooks({
  resolve: (nombre, contexto, seguir) => {
    const doble = DOBLES[nombre.endsWith("/lib/auth") ? "auth" : nombre];

    return doble ? { url: `data:text/javascript,${encodeURIComponent(doble)}`, format: "module", shortCircuit: true } : seguir(nombre, contexto);
  },
});

// `requerirPermiso` y `requerirRol` comprueban de verdad: una acción con la puerta equivocada tiene que hacer fallar su prueba.
Object.assign(globalThis, {
  __esDe: (roles: string[]) => {
    const rol = (globalThis as { __sesion?: { rol: Rol } | null }).__sesion?.rol;

    return rol !== undefined && (esRolTotal(rol) || roles.includes(rol));
  },
  __puede: (permiso: Permiso) => {
    const sesion = (globalThis as { __sesion?: UsuarioConPermisos | null }).__sesion;

    return Boolean(sesion) && usuarioTienePermiso(sesion!, permiso);
  },
});

type Peticion = { metodo: string; url: string; cuerpo: string };
export const red: Peticion[] = [];
let responder: (p: Peticion) => unknown = () => ({});

export const alPedir = (f: (p: Peticion) => unknown) => (responder = f);

globalThis.fetch = (async (url: string | URL | Request, opciones?: RequestInit) => {
  const p = { metodo: opciones?.method ?? "GET", url: String(url), cuerpo: typeof opciones?.body === "string" ? opciones.body : "" };
  const datos = responder(p);

  red.push(p);

  return datos instanceof Response ? datos : Response.json(datos);
}) as typeof fetch;

/** Quién llama a las acciones desde ahora. `permisos` es el reparto completo de su rol, sin sumar el de fábrica. */
export function entrar(id: string, rol: string, permisos?: string[]) {
  Object.assign(globalThis, { __sesion: { id, realId: id, rol, rolReal: rol, nombre: `Zz ${rol}`, ...(permisos && { permisosRol: permisos }) } });
}

export const salir = () => Object.assign(globalThis, { __sesion: null });
export const galletas = (g: Record<string, string>) => Object.assign(globalThis, { __galletas: g });

export function formulario(campos: Record<string, string | File>): FormData {
  const f = new FormData();

  for (const [k, v] of Object.entries(campos)) f.set(k, v);

  return f;
}

/** Cada regla en su propio punto de guardado: si una falla, las demás se comprueban igual y nada pasa de una a otra. */
export function reglas(una: (sql: string) => Promise<unknown>) {
  return async (nombre: string, comprobar: () => Promise<void>) => {
    await una("SAVEPOINT regla");
    try {
      await comprobar();
      console.log(`✓ ${nombre}`);
    } catch (error) {
      process.exitCode = 1;
      console.log(`✗ ${nombre}\n   ${error instanceof Error ? error.message.split("\n").slice(0, 6).join("\n   ") : error}`);
    } finally {
      await una("ROLLBACK TO SAVEPOINT regla");
    }
  };
}
