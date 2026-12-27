import {
  esPermisoContable,
  esPermisoTecnico,
  esRolTotal,
  ROLES_CONTABLES,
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

/** Contabilidad se maneja como la cuenta misma (`validarCambioDeCuenta`): solo owner y developer. */
const soloLoTocaUnRolTotal = (rol: Rol): boolean => esRolTotal(rol) || rol === "contabilidad";

/** Un rol total no se edita nunca; un admin tampoco edita el suyo ni el de contabilidad. */
export function puedeTocarRol(autor: AutorPermisos, rol: Rol): boolean {
  if (esRolTotal(rol)) return false;
  return esRolTotal(autor.rol) || (rol !== autor.rol && !soloLoTocaUnRolTotal(rol));
}

/** Un admin no se cambia a sí mismo ni toca cuentas owner, developer o de contabilidad. */
export function puedeTocarPersona(autor: AutorPermisos, persona: { id: string; rol: Rol }): boolean {
  if (esRolTotal(autor.rol)) return true;
  return persona.id !== autor.id && !soloLoTocaUnRolTotal(persona.rol);
}

/**
 * Nadie reparte lo técnico; un admin solo reparte (o retira) lo que él mismo tiene. Lo contable solo lo reparte
 * quien lo ejerce (el owner) y solo a contabilidad: dárselo a otro rol no tendría efecto (`usuarioTienePermiso`). El
 * developer también ajusta a un contable, porque puede crear la cuenta; él sigue sin ver los datos.
 */
export function puedeRepartirPermiso(autor: AutorPermisos, permiso: Permiso, destino: Rol): boolean {
  if (esPermisoTecnico(permiso)) return false;
  if (esPermisoContable(permiso)) {
    return ROLES_CONTABLES.includes(destino) && (usuarioTienePermiso(autor, permiso) || (destino === "contabilidad" && esRolTotal(autor.rol)));
  }
  return esRolTotal(autor.rol) || usuarioTienePermiso(autor, permiso);
}

/**
 * Asistente del contable (decisión del usuario, 23 dic 2026): el rol `contabilidad` SIN esto. Registra, concilia y
 * consulta; aprobar, escribir asientos a mano, cerrar, configurar y la nómina siguen siendo del contable. Se guarda
 * como cambios personales (`usuario_permiso`), no como un rol nuevo, así que cada permiso se puede devolver suelto.
 */
export const PERMISOS_QUE_NO_TIENE_EL_ASISTENTE = [
  "contabilidad.aprobar",
  "contabilidad.asiento_manual",
  "contabilidad.cerrar_periodo",
  "contabilidad.configurar",
  "contabilidad.nomina",
] as const satisfies readonly Permiso[];

/** ¿Puede este autor hacer (o deshacer) asistente del contable a esa persona? */
export function puedeHacerAsistente(autor: AutorPermisos, persona: { id: string; rol: Rol }): boolean {
  return (
    persona.rol === "contabilidad" &&
    puedeTocarPersona(autor, persona) &&
    PERMISOS_QUE_NO_TIENE_EL_ASISTENTE.every((p) => puedeRepartirPermiso(autor, p, persona.rol))
  );
}
