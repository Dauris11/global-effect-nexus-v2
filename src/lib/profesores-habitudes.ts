import { usuarioTienePermiso, type Permiso, type UsuarioConPermisos } from "@/lib/rbac";

/**
 * Quién sigue el trabajo de los profesores de Habitudes: la dirección del programa y quien ya lee todos los expedientes
 * (Administración, que en la base no tiene `habitudes.supervisar`). Un profesor no: vería a los estudiantes de otro.
 */
export const PERMISOS_SEGUIR_PROFESORES = ["habitudes.supervisar", "expedientes.leer"] as const satisfies readonly Permiso[];

export const puedeSeguirProfesores = (usuario: UsuarioConPermisos): boolean => PERMISOS_SEGUIR_PROFESORES.some((p) => usuarioTienePermiso(usuario, p));
