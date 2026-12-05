import { DIVISOR_SALARIO_DIARIO } from "./nomina-vacaciones";

/**
 * Cálculos compartidos (cliente y servidor) para el formulario
 * «Tardanzas o Permisos» del módulo de Nómina (Código de Trabajo RD).
 */

export const HORAS_JORNADA_DIARIA = 8;

export type CalculoTardanzaPermiso = {
  salarioMensualBase: number;
  salarioDiario: number;
  valorHoraOrdinaria: number;
  horasDescontar: number;
  montoDescuento: number;
};

function redondear2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/** Valida formato HH:MM (00:00 a 23:59) y devuelve minutos desde medianoche. */
export function parsearHoraMinutos(valor: string): number | null {
  const m = String(valor ?? "").trim().match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Calcula las horas decimales a descontar a partir de Hora de Entrada menos Hora de Salida
 * (ej. salida 08:00, entrada 10:30 → 2.50 hrs). Devuelve 0 si la entrada no es posterior a la salida.
 */
export function calcularHorasEntreHorarios(
  horaSalida: string,
  horaEntrada: string,
): number {
  const minSalida = parsearHoraMinutos(horaSalida);
  const minEntrada = parsearHoraMinutos(horaEntrada);
  if (minSalida === null || minEntrada === null || minEntrada <= minSalida) {
    return 0;
  }
  return redondear2((minEntrada - minSalida) / 60);
}

/**
 * Calcula el descuento por tardanza o permiso:
 * - Salario Diario = Salario Mensual Base / 23.83
 * - Valor Hora Ordinaria = Salario Diario / 8
 * - Monto a Descontar = Horas a Descontar × Valor Hora Ordinaria
 */
export function calcularTardanzaPermiso(params: {
  salarioMensualBase: number;
  horasDescontar: number;
}): CalculoTardanzaPermiso {
  const salarioMensualBase = Math.max(0, redondear2(params.salarioMensualBase));
  const horasDescontar = Math.max(0, redondear2(params.horasDescontar));
  const salarioDiario = redondear2(salarioMensualBase / DIVISOR_SALARIO_DIARIO);
  const valorHoraOrdinaria = redondear2(salarioDiario / HORAS_JORNADA_DIARIA);
  const montoDescuento = redondear2(horasDescontar * valorHoraOrdinaria);

  return {
    salarioMensualBase,
    salarioDiario,
    valorHoraOrdinaria,
    horasDescontar,
    montoDescuento,
  };
}
