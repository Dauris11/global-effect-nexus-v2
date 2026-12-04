/**
 * Cálculos compartidos (cliente y servidor) para el Formulario de Vacaciones
 * del módulo de Nómina (Código de Trabajo RD — divisor 23.83 y TSS).
 */

export const DIVISOR_SALARIO_DIARIO = 23.83;

export type TasasTssVacaciones = {
  afpEmpleado: number;
  sfsEmpleado: number;
  afpPatronal: number;
  sfsPatronal: number;
  srlPatronal: number;
};

export const TASAS_TSS_VACACIONES_DEFECTO: TasasTssVacaciones = {
  afpEmpleado: 0.0287,
  sfsEmpleado: 0.0304,
  afpPatronal: 0.071,
  sfsPatronal: 0.0709,
  srlPatronal: 0.011,
};

export type CalculoVacaciones = {
  salarioMensualBase: number;
  salarioDiario: number;
  diasHabiles: number;
  montoBruto: number;
  deduccionAfp: number;
  deduccionSfs: number;
  totalTssEmpleado: number;
  netoPagar: number;
  aporteAfpPatronal: number;
  aporteSfsPatronal: number;
  aporteSrlPatronal: number;
  totalTssPatronal: number;
};

function redondear2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * Calcula los días hábiles (lunes a viernes, excluyendo sábados y domingos)
 * entre la fecha de salida (inicio del disfrute) y la fecha de entrada
 * (reincorporación laboral, excluida del disfrute salvo cuando ambas coinciden
 * en un día hábil).
 */
export function calcularDiasHabilesVacaciones(
  fechaSalidaIso: string,
  fechaEntradaIso: string,
): number {
  const m1 = fechaSalidaIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = fechaEntradaIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return 0;

  const inicio = new Date(Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3])));
  const fin = new Date(Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3])));
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || fin < inicio) {
    return 0;
  }

  // Si salida y entrada son el mismo día: cuenta 1 si es hábil, 0 si es fin de semana.
  if (inicio.getTime() === fin.getTime()) {
    const dow = inicio.getUTCDay();
    return dow === 0 || dow === 6 ? 0 : 1;
  }

  let dias = 0;
  const cursor = new Date(inicio.getTime());
  while (cursor < fin) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dias++;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dias;
}

/**
 * Calcula el pago anticipado de vacaciones:
 * - Salario Diario = Salario Mensual Base / 23.83
 * - Monto Bruto = Días Hábiles * Salario Diario
 * - Deducciones TSS empleado (AFP 2.87% + SFS 3.04%) sobre Monto Bruto
 * - Neto a Pagar Anticipado = Monto Bruto - Deducciones TSS empleado
 * - Aportes TSS patronal proporcionales (para el asiento de cuenta puente)
 */
export function calcularVacaciones(params: {
  salarioMensualBase: number;
  diasHabiles: number;
  cotizaTss?: boolean;
  tasas?: Partial<TasasTssVacaciones>;
}): CalculoVacaciones {
  const salarioMensualBase = Math.max(0, redondear2(params.salarioMensualBase));
  const diasHabiles = Math.max(0, Math.trunc(params.diasHabiles || 0));
  const cotizaTss = params.cotizaTss ?? true;
  const tasas: TasasTssVacaciones = {
    ...TASAS_TSS_VACACIONES_DEFECTO,
    ...(params.tasas ?? {}),
  };

  const salarioDiario = redondear2(salarioMensualBase / DIVISOR_SALARIO_DIARIO);
  const montoBruto = redondear2(diasHabiles * salarioDiario);

  const deduccionAfp = cotizaTss ? redondear2(montoBruto * tasas.afpEmpleado) : 0;
  const deduccionSfs = cotizaTss ? redondear2(montoBruto * tasas.sfsEmpleado) : 0;
  const totalTssEmpleado = redondear2(deduccionAfp + deduccionSfs);
  const netoPagar = Math.max(0, redondear2(montoBruto - totalTssEmpleado));

  const aporteAfpPatronal = cotizaTss ? redondear2(montoBruto * tasas.afpPatronal) : 0;
  const aporteSfsPatronal = cotizaTss ? redondear2(montoBruto * tasas.sfsPatronal) : 0;
  const aporteSrlPatronal = cotizaTss ? redondear2(montoBruto * tasas.srlPatronal) : 0;
  const totalTssPatronal = redondear2(aporteAfpPatronal + aporteSfsPatronal + aporteSrlPatronal);

  return {
    salarioMensualBase,
    salarioDiario,
    diasHabiles,
    montoBruto,
    deduccionAfp,
    deduccionSfs,
    totalTssEmpleado,
    netoPagar,
    aporteAfpPatronal,
    aporteSfsPatronal,
    aporteSrlPatronal,
    totalTssPatronal,
  };
}
