import type { Permiso } from "@/lib/rbac";

/** Las partes escritas del manual, en el orden de `docs/estado/plan-manual.md`. */
export const PARTES_MANUAL = ["comun", "contabilidad"] as const;

export type ParteManual = (typeof PARTES_MANUAL)[number];

export const GRUPOS_MANUAL = [
  "entrar",
  "diaADia",
  "reuniones",
  "elly",
  "cajas",
  "proveedores",
  "bancos",
  "ingresos",
  "nomina",
  "libros",
  "impuestos",
  "control",
  "sinInternet",
] as const;

export type GrupoManual = (typeof GRUPOS_MANUAL)[number];

/** Quién la ve: el permiso de la ACCIÓN que explica, no el de abrir la pantalla. */
type Acceso =
  | { permiso: Permiso; algunPermiso?: never; universal?: never }
  | { algunPermiso: readonly Permiso[]; permiso?: never; universal?: never }
  | { universal: true; permiso?: never; algunPermiso?: never };

/**
 * Una tarea del manual. La página, el PDF y Elly salen de aquí.
 *
 * Los botones y campos se citan por su clave (`«{contab.cxp.pagar}»`) y no copiando el texto: si mañana cambia la
 * etiqueta, el manual cambia con ella. `{app:…}` son las de la app de Windows y Mac.
 * `scripts/probar-manual.ts` avisa si una clave deja de existir o de usarse.
 */
export type TareaManual = Acceso & {
  id: string;
  parte: ParteManual;
  grupo: GrupoManual;
  titulo: string;
  para: string;
  /** Pantallas donde se hace. Vacía si no es una pantalla del portal. */
  rutas: readonly string[];
  /** Condición que el permiso no dice: «solo el supervisor de la caja». */
  quien?: string;
  pasos: readonly string[];
  despues: string;
  errores: readonly { pasa: string; hacer: string }[];
  captura?: { archivo: string; ancho: number; alto: number; texto: string };
};
