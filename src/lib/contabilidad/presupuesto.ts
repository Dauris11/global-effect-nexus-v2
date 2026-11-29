/**
 * Valores del módulo de Presupuesto que comparten servidor, rutas y componentes
 * cliente (un cliente no puede importar valores de `server/.../consultas`).
 */
export type CategoriaPresupuesto = "gasto" | "ingreso";

/** El segmento `[categoria]` de la URL llega como texto libre: se valida aquí. */
export function esCategoriaPresupuesto(valor: string): valor is CategoriaPresupuesto {
  return valor === "gasto" || valor === "ingreso";
}
