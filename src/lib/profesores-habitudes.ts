import { usuarioTienePermiso, type Permiso, type UsuarioConPermisos } from "@/lib/rbac";

/**
 * Quién sigue el trabajo de los profesores de Habitudes: la dirección del programa y quien ya lee todos los expedientes
 * (Administración, que en la base no tiene `habitudes.supervisar`). Un profesor no: vería a los estudiantes de otro.
 */
export const PERMISOS_SEGUIR_PROFESORES = ["habitudes.supervisar", "expedientes.leer"] as const satisfies readonly Permiso[];

/** Quién abre la galería de evidencias: el equipo de Habitudes y, para revisar, quien sigue a los profesores. */
export const PERMISOS_VER_EVIDENCIAS = ["habitudes.recursos.leer", ...PERMISOS_SEGUIR_PROFESORES] as const satisfies readonly Permiso[];

export const puedeVerEvidencias = (usuario: UsuarioConPermisos): boolean => PERMISOS_VER_EVIDENCIAS.some((p) => usuarioTienePermiso(usuario, p));

/**
 * Quién abre la precalificación y el reclutamiento: quien recluta y, solo para ver, quien ya lee todos los expedientes
 * (Administración, decisión del 27 dic 2026). Escribir sigue pidiendo `expedientes.postular` en cada acción.
 */
export const PERMISOS_VER_RECLUTAMIENTO = ["expedientes.postular", "expedientes.leer"] as const satisfies readonly Permiso[];

export const puedeVerReclutamiento = (usuario: UsuarioConPermisos): boolean => PERMISOS_VER_RECLUTAMIENTO.some((p) => usuarioTienePermiso(usuario, p));

/** Qué ve y si puede tocar: `veTodo` no da permiso de nada, solo quita el filtro de «los suyos». */
export function alcanceReclutamiento(usuario: UsuarioConPermisos): { veTodo: boolean; soloLectura: boolean } {
  const soloLectura = !usuarioTienePermiso(usuario, "expedientes.postular");

  return { soloLectura, veTodo: usuarioTienePermiso(usuario, "habitudes.supervisar") || (soloLectura && usuarioTienePermiso(usuario, "expedientes.leer")) };
}

export const puedeSeguirProfesores = (usuario: UsuarioConPermisos): boolean => PERMISOS_SEGUIR_PROFESORES.some((p) => usuarioTienePermiso(usuario, p));
