import { itemsDeArea, menuDe } from "@/lib/nav";
import { permisosEfectivos, usuarioTieneAlgunPermiso, usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";

import { MANUAL_COMUN } from "./comun";
import { MANUAL_CONTABILIDAD } from "./contabilidad";
import { ETIQUETAS_APP } from "./etiquetas-app";
import type { TareaManual } from "./tipos";

export const TAREAS_MANUAL: readonly TareaManual[] = [...MANUAL_COMUN, ...MANUAL_CONTABILIDAD];

/** Se abren desde el menú de la cuenta o antes de entrar: no salen en ningún menú de rol. */
const FUERA_DEL_MENU = ["/login", "/configuracion/perfil", "/configuracion/apariencia"];

/**
 * Las tareas que esta persona puede hacer, cada una con SU pantalla («Solicitudes» no es la misma para un estudiante).
 * La página, el PDF y Elly filtran por aquí, y siempre por permiso, nunca por rol.
 */
export function tareasDe(usuario: UsuarioConPermisos): { tarea: TareaManual; ruta: string | null }[] {
  const enMenu = new Set(menuDe(usuario.rol, new Set(permisosEfectivos(usuario))).flatMap(itemsDeArea).map((i) => i.href));

  return TAREAS_MANUAL.flatMap((tarea) => {
    if (tarea.permiso && !usuarioTienePermiso(usuario, tarea.permiso)) return [];
    if (tarea.algunPermiso && !usuarioTieneAlgunPermiso(usuario, tarea.algunPermiso)) return [];

    const ruta = tarea.rutas.find((r) => enMenu.has(r) || FUERA_DEL_MENU.includes(r)) ?? null;

    // Universal pero sin pantalla para este rol: el chofer, por ejemplo, no hace solicitudes.
    if (tarea.universal && tarea.rutas.length > 0 && !ruta) return [];

    return [{ tarea, ruta: ruta ?? (tarea.rutas.length === 1 ? tarea.rutas[0] : null) }];
  });
}

export const REFERENCIA = /\{(app:)?([\w.-]+)\}/g;

/** Cambia cada `{clave}` por el texto que la persona ve en ese botón o campo. */
export function conEtiquetas(texto: string, mensajes: Record<string, unknown>, idioma: "es" | "en"): string {
  return texto.replace(REFERENCIA, (_, app: string | undefined, clave: string) => {
    if (app) return ETIQUETAS_APP[clave]?.[idioma] ?? clave;

    const valor = clave.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), mensajes);

    return typeof valor === "string" ? valor : clave;
  });
}
