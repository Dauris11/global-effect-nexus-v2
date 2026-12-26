import type { HerramientaModelo } from "@/lib/gemini";
import {
  usuarioTieneAlgunPermiso,
  usuarioTienePermiso,
  type UsuarioConPermisos,
} from "@/lib/rbac";

import { HERRAMIENTAS_ACADEMICAS } from "./academico";
import { HERRAMIENTAS_ADMINISTRATIVAS } from "./administrativo";
import { HERRAMIENTAS_COMUNIDAD } from "./comunidad";
import { HERRAMIENTAS_CONTABILIDAD } from "./contabilidad";
import { HERRAMIENTAS_GENERALES } from "./generales";
import { HERRAMIENTAS_PENDIENTES } from "./pendientes";
import type { Herramienta } from "./tipos";
import { HERRAMIENTAS_TRABAJO } from "./trabajo";

/**
 * Catálogo de herramientas y quién las ve.
 *
 * El acceso depende de los permisos RBAC reales del usuario (rol + excepciones
 * personales) y del modo activo (`consultas` vs `acciones`): en `consultas` solo
 * se exponen lecturas; en `acciones` (con `ia.acciones`) se habilitan todas las
 * facultades y acciones permitidas para ese usuario.
 */
export const HERRAMIENTAS: readonly Herramienta[] = [
  ...HERRAMIENTAS_PENDIENTES,
  ...HERRAMIENTAS_TRABAJO,
  ...HERRAMIENTAS_COMUNIDAD,
  ...HERRAMIENTAS_GENERALES,
  ...HERRAMIENTAS_CONTABILIDAD,
  ...HERRAMIENTAS_ACADEMICAS,
  ...HERRAMIENTAS_ADMINISTRATIVAS,
];

export function puedeUsarHerramienta(
  usuario: UsuarioConPermisos,
  herramienta: Herramienta,
  modo: "consultas" | "acciones" = "acciones",
): boolean {
  if (herramienta.soloPersonal && usuario.rol === "estudiante") return false;
  if (
    herramienta.roles &&
    herramienta.roles.length > 0 &&
    !herramienta.permiso &&
    !herramienta.algunPermiso &&
    !herramienta.roles.includes(usuario.rol)
  ) {
    return false;
  }
  if (herramienta.permiso && !usuarioTienePermiso(usuario, herramienta.permiso)) {
    return false;
  }
  if (
    herramienta.algunPermiso &&
    !usuarioTieneAlgunPermiso(usuario, herramienta.algunPermiso)
  ) {
    return false;
  }
  if (herramienta.nivel === "confirmacion" || herramienta.soloModoAccion) {
    if (modo !== "acciones") return false;
    if (!usuarioTienePermiso(usuario, "ia.acciones")) return false;
  }
  return true;
}

export function herramientasVisibles(
  usuario: UsuarioConPermisos,
  modo: "consultas" | "acciones" = "acciones",
): Herramienta[] {
  return HERRAMIENTAS.filter((h) => puedeUsarHerramienta(usuario, h, modo));
}

export function buscarHerramienta(nombre: string): Herramienta | undefined {
  return HERRAMIENTAS.find((h) => h.nombre === nombre);
}

export function definiciones(lista: readonly Herramienta[]): HerramientaModelo[] {
  return lista.map((h) => ({
    name: h.nombre,
    description: h.descripcion,
    input_schema: h.esquema,
  }));
}
