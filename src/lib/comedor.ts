/**
 * Valores del comedor que comparten servidor y cliente.
 *
 * `antes` (no ha abierto) · `abierto` (se inscribe a la lista, hasta `comedor.cierre`) · `espera`
 * (después del cierre y hasta `comedor.almuerzo`: solo lista de espera y quitarse) · `cerrado`.
 */
export type FaseComedor = "antes" | "abierto" | "espera" | "cerrado";
