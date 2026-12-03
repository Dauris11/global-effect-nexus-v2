/**
 * Retenciones de ISR y de ITBIS (DGII, República Dominicana): tipos y cálculo.
 *
 * El CATÁLOGO ya no vive aquí: está en `contabilidad.retencion_factura` (migración 0175) y lo
 * mantiene Contabilidad en Configuración › Parámetros legales › Retenciones de factura. Su carga
 * inicial fue el folleto `Retenciones-ISR-ITBIS.pdf` (Impuestos Internos, jul 2025). Por eso cada
 * función recibe el catálogo: el servidor lo lee de la base y el formulario lo recibe por props.
 *
 * Cómo se calculan los montos (aritmética exacta en centavos, sin float):
 *   · Retenciones de ISR: porcentaje directo sobre el monto facturado (ej. 10%, 2%).
 *   · Retenciones de ITBIS: al ser una entidad sin fines de lucro (ASFL) que no
 *     desglosa ITBIS aparte en el formulario de factura, las tasas sobre el ITBIS
 *     general del 18% se expresan por su tasa efectiva sobre el monto:
 *       - 100% del ITBIS (18%) → 0.18 del monto
 *       -  30% del ITBIS (18%) → 0.054 del monto (30% × 18%)
 *       -   2% del monto (tarjetas de crédito/débito, Norma 06-23) → 0.02 del monto
 */

export type ImpuestoRetencion = "isr" | "itbis";
export type AplicaProveedor = "fisica" | "juridica" | "ambos";

export type ReglaRetencion = {
  codigo: string;
  impuesto: ImpuestoRetencion;
  /** Tasa efectiva sobre el monto de la factura (ej. 0.10 = 10%, 0.054 = 30% del 18%). */
  tasa: number;
  /** Texto breve del porcentaje mostrado al usuario (ej. "10%", "30% del ITBIS (5.4%)"). */
  etiquetaTasa: string;
  nombre: { es: string; en: string };
  baseLegal: string;
  aplicaA: AplicaProveedor;
  /** Desactivada: ya no se ofrece al registrar, pero las facturas viejas la siguen mostrando. */
  activo: boolean;
};

/** La retención de un código, activa o no (una factura vieja puede usar una ya desactivada). */
export function retencionPorCodigo(
  catalogo: readonly ReglaRetencion[],
  codigo: string | null | undefined,
): ReglaRetencion | null {
  if (!codigo) return null;
  return catalogo.find((r) => r.codigo === codigo) ?? null;
}

/**
 * Ordena las retenciones poniendo primero las recomendadas para el tipo de
 * proveedor (`fisica` = informal/profesional independiente, `juridica` = formal/jurídico).
 */
export function retencionesParaProveedor(
  catalogo: readonly ReglaRetencion[],
  impuesto: ImpuestoRetencion,
  tipoProveedor?: "fisica" | "juridica",
): ReglaRetencion[] {
  // Solo las activas: una desactivada no se ofrece en una factura nueva.
  const lista = catalogo.filter((r) => r.impuesto === impuesto && r.activo);
  if (!tipoProveedor) return [...lista];
  const recomendadas = lista.filter((r) => r.aplicaA === tipoProveedor || r.aplicaA === "ambos");
  const otras = lista.filter((r) => r.aplicaA !== tipoProveedor && r.aplicaA !== "ambos");
  return [...recomendadas, ...otras];
}

/**
 * Calcula la retención en centavos exactos a partir de un monto decimal (string)
 * y el código de retención elegido. Devuelve "0.00" si no hay monto o regla.
 */
export function calcularMontoRetencion(
  catalogo: readonly ReglaRetencion[],
  montoStr: string,
  codigoRetencion: string | null | undefined,
): string {
  const regla = retencionPorCodigo(catalogo, codigoRetencion);
  if (!regla) return "0.00";
  const limpio = montoStr.replace(/,/g, "").trim();
  const num = Number(limpio);
  if (!Number.isFinite(num) || num <= 0) return "0.00";
  const centavosBase = Math.round(num * 100);
  const centavosRet = Math.round(centavosBase * regla.tasa);
  return (centavosRet / 100).toFixed(2);
}

/** Calcula el ITBIS general (18%) en centavos exactos sobre el monto base. */
export function calcularItbis(montoStr: string): string {
  const limpio = montoStr.replace(/,/g, "").trim();
  const num = Number(limpio);
  if (!Number.isFinite(num) || num <= 0) return "0.00";
  const centavosBase = Math.round(num * 100);
  const centavosItbis = Math.round(centavosBase * 0.18);
  return (centavosItbis / 100).toFixed(2);
}
