/**
 * Utilidades compartidas (cliente y servidor) para la ficha de empleados
 * del módulo de Nómina (Etapa #2).
 */

export const SEXOS_EMPLEADO = ["M", "F"] as const;
export type SexoEmpleado = (typeof SEXOS_EMPLEADO)[number];

export const ESTADOS_EMPLEADO_FORM = ["activo", "inactivo"] as const;
export type EstadoEmpleadoForm = (typeof ESTADOS_EMPLEADO_FORM)[number];

/** Normaliza una cédula o pasaporte para comparar duplicados (sin espacios ni guiones, en mayúsculas). */
export function normalizarDocumentoIdentidad(valor: string): string {
  return valor.trim().replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * Determina el `tipo_id` e `identificacion` válidos para `contabilidad.tercero`
 * a partir de una cédula o pasaporte.
 */
export function clasificarDocumentoParaTercero(valor: string): {
  tipoId: "cedula" | "pasaporte";
  identificacion: string;
} | null {
  const limpio = valor.trim();
  if (limpio.length < 3) return null;
  const soloDigitos = limpio.replace(/[\s-]+/g, "");
  if (/^[0-9]{11}$/.test(soloDigitos)) {
    return { tipoId: "cedula", identificacion: soloDigitos };
  }
  return { tipoId: "pasaporte", identificacion: limpio };
}

/**
 * Valida una fecha estrictamente en formato DD/MM/YYYY comprobando que exista
 * en el calendario real (p. ej. rechaza 31/02/2026) y la devuelve en ISO YYYY-MM-DD.
 */
export function parsearFechaDdMmYyyy(valor: string): string | null {
  const texto = valor.trim();
  const m = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const anio = Number(m[3]);
  if (anio < 1900 || anio > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return null;
  }
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Convierte YYYY-MM-DD → DD/MM/YYYY. Si ya viene en DD/MM/YYYY lo devuelve igual. */
export function formatearFechaDdMmYyyy(valor: string | null | undefined): string {
  if (!valor) return "";
  const texto = valor.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(texto)) return texto;
  const m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return texto;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Formatea progresivamente la entrada del usuario como DD/MM/YYYY mientras escribe. */
export function aplicarMascaraFechaDdMmYyyy(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

/** Parsea y valida un salario positivo (> 0) con hasta 2 decimales. */
export function parsearSalarioPositivo(valor: string | number): number | null {
  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || valor <= 0) return null;
    return Math.round(valor * 100) / 100;
  }
  const limpio = valor.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const num = Number(limpio);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}
