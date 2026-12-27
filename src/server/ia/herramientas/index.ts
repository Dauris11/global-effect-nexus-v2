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
import { HERRAMIENTAS_MANUAL } from "./manual";
import { HERRAMIENTAS_PENDIENTES } from "./pendientes";
import { PROHIBIDAS, type Herramienta, type UsuarioHerramienta } from "./tipos";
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
  ...HERRAMIENTAS_MANUAL,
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
  if ((PROHIBIDAS as readonly string[]).includes(herramienta.nombre)) return false;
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

/** Lo que cabe en una lista de `ai_accion` (`sanitizar` la corta ahí). */
const MAXIMO_LISTA = 20;

/** Por qué no se puede usar con esos argumentos, dicho al modelo para que lo corrija, o `null`. */
export function argumentosInvalidos(herramienta: Herramienta, argumentos: Record<string, unknown>): string | null {
  for (const [clave, valor] of Object.entries(argumentos)) {
    const opciones = (herramienta.esquema.properties?.[clave] as { enum?: readonly string[] } | undefined)?.enum;

    if (opciones && valor !== null && valor !== undefined && valor !== "" && !opciones.includes(String(valor))) {
      return `Valor no admitido en «${clave}». Usa uno de: ${opciones.join(", ")}.`;
    }
    // Una propuesta se guarda tal cual se aprueba: si no cabe entera, se parte en vez de perder el final.
    if (herramienta.nivel === "confirmacion" && Array.isArray(valor) && valor.length > MAXIMO_LISTA) {
      return `«${clave}» trae ${valor.length} elementos y el máximo por propuesta es ${MAXIMO_LISTA}: divídelo en varias propuestas.`;
    }
  }

  return null;
}

/** El texto de la tarjeta de aprobación: qué se va a hacer y sobre quién. `null` si no hay a quién. */
export async function textoDePropuesta(herramienta: Herramienta, usuario: UsuarioHerramienta, argumentos: Record<string, unknown>, idioma: "es" | "en"): Promise<string | null> {
  const sujeto = herramienta.sujeto ? await herramienta.sujeto(usuario, argumentos) : "";

  return sujeto === null ? null : [herramienta.resumir(argumentos, idioma), sujeto].filter(Boolean).join(" · ");
}

export function definiciones(lista: readonly Herramienta[]): HerramientaModelo[] {
  return lista.map((h) => ({
    name: h.nombre,
    description: h.descripcion,
    input_schema: h.esquema,
  }));
}
