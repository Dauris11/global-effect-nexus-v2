import {
  esPermisoTecnico,
  esRolTotal,
  usuarioTienePermiso,
  type Permiso,
  type Rol,
  type UsuarioConPermisos,
} from "@/lib/rbac";

/*
 * Quién puede tocar qué en la pantalla de Permisos (20 dic 2026: se abrió al admin, antes solo owner).
 * El owner y el developer siguen sin topes. Un admin entra con `usuarios.administrar`, pero sin estos
 * límites podría darse a sí mismo, o a su propio rol, cualquier permiso: una escalada con un clic.
 * Lo comparten la acción (que es la que manda) y la pantalla (que solo apaga lo que no puede guardar).
 */

export type AutorPermisos = UsuarioConPermisos & { id: string };

/** Un rol total no se edita nunca; un admin tampoco edita el suyo. */
export function puedeTocarRol(autor: AutorPermisos, rol: Rol): boolean {
  if (esRolTotal(rol)) return false;
  return esRolTotal(autor.rol) || rol !== autor.rol;
}

/** Un admin no se cambia a sí mismo ni toca cuentas owner o developer. */
export function puedeTocarPersona(autor: AutorPermisos, persona: { id: string; rol: Rol }): boolean {
  if (esRolTotal(autor.rol)) return true;
  return persona.id !== autor.id && !esRolTotal(persona.rol);
}

/** Nadie reparte lo técnico; un admin solo reparte (o retira) lo que él mismo tiene. */
export function puedeRepartirPermiso(autor: AutorPermisos, permiso: Permiso): boolean {
  if (esPermisoTecnico(permiso)) return false;
  return esRolTotal(autor.rol) || usuarioTienePermiso(autor, permiso);
}
