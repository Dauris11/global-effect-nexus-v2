import { PERMISOS_QUE_NO_TIENE_EL_ASISTENTE } from "@/lib/permisos-edicion";
import { esPermisoContable, PERMISOS, usuarioTienePermiso, type Permiso, type UsuarioConPermisos } from "@/lib/rbac";

/**
 * El equipo del contable (decisión del usuario, 26 dic 2026): el contable crea a otros contables con accesos limitados y
 * elige uno a uno qué puede hacer cada quien. Es la misma cuenta `contabilidad` con permisos retirados, no un rol nuevo.
 */

/** Los accesos que se eligen al crear a un ayudante, en el orden de la pantalla. */
export const ACCESOS_DEL_EQUIPO: readonly Permiso[] = PERMISOS.filter(esPermisoContable);

/** Sin esto la cuenta no abre nada: no se puede quitar. */
export const ACCESO_BASICO: Permiso = "contabilidad.leer";

/**
 * Contable pleno: tiene todo lo que un ayudante no tiene de fábrica. Solo él maneja al equipo; si bastara el rol, un
 * ayudante podría crear a otro con más accesos que los suyos.
 */
export const esContablePleno = (usuario: UsuarioConPermisos): boolean =>
  usuario.rol === "contabilidad" && PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.every((p) => usuarioTienePermiso(usuario, p));

export type ErrorAccesos = "accesos_ajenos" | "accesos_plenos";

/**
 * Lo que se le puede dejar a un ayudante: nada que el autor no tenga, y nunca todo. Un segundo contable pleno solo lo
 * crean los dueños o un desarrollador, desde Usuarios.
 */
export function validarAccesos(autor: UsuarioConPermisos, elegidos: readonly Permiso[]): ErrorAccesos | null {
  if (elegidos.some((p) => !ACCESOS_DEL_EQUIPO.includes(p) || !usuarioTienePermiso(autor, p))) return "accesos_ajenos";
  if (PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.every((p) => elegidos.includes(p))) return "accesos_plenos";
  return null;
}
