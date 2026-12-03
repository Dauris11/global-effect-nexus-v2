/**
 * Calculadora de Prestaciones Laborales de la República Dominicana
 * conforme al Código de Trabajo (Ley 16-92) y criterio del Ministerio de Trabajo (RD).
 *
 * Función matemática pura, ejecutable tanto en el servidor como en el cliente.
 *
 * Artículos aplicables:
 * - Preaviso (Art. 76):
 *   - 3 a < 6 meses: 7 días
 *   - 6 meses a < 1 año: 14 días
 *   - 1 año en adelante: 28 días
 * - Auxilio de Cesantía (Art. 80):
 *   - 3 a < 6 meses: 6 días
 *   - 6 meses a < 1 año: 13 días
 *   - 1 a < 5 años: 21 días por año (+ 6 días si fracción 3..5m, + 13 días si 6..11m)
 *   - 5 años en adelante: 23 días por año (+ 6 días si fracción 3..5m, + 13 días si 6..11m)
 * - Vacaciones no disfrutadas (Art. 177 y Art. 180):
 *   - 1 a < 5 años: 14 días · 5 años en adelante: 18 días
 *   - Escala proporcional Art. 180 (< 1 año): 5m=6d, 6m=7d, 7m=8d, 8m=9d, 9m=10d, 10m=11d, 11m=12d
 * - Salario de Navidad / Regalía Pascual (Art. 219): duodécima parte de lo devengado en el año.
 * - Factor diario para mensual: salario / 23.83 (Art. 24 del Reglamento 258-93).
 */

export type MesSalarioPrestacion = {
  salario: number;
  comisiones: number;
};

export type CalculoPrestacionesInput = {
  salarioMensual?: number;
  /** Hasta 12 últimos salarios mensuales (si se pasa, determina sumatoria y promedios). */
  salariosMensuales?: MesSalarioPrestacion[];
  fechaIngreso: string;
  fechaSalida: string;
  incluyePreaviso: boolean;
  incluyeCesantia: boolean;
  incluyeVacaciones?: boolean;
  incluyeRegalia?: boolean;
  diasVacacionesPendientes?: number;
  mesesTrabajadosEnAnio?: number;
};

export type CalculoPrestacionesOutput = {
  antiguedadAnios: number;
  antiguedadMeses: number;
  antiguedadDias: number;
  sumatoriaSalarios: number;
  mesesConSalario: number;
  salarioPromedioMensual: number;
  salarioDiario: number;
  diasPreaviso: number;
  montoPreaviso: number;
  diasCesantia: number;
  montoCesantia: number;
  diasVacacionesSugeridos: number;
  diasVacaciones: number;
  montoVacaciones: number;
  mesesRegalia: number;
  diasRegalia: number;
  montoRegaliaPascual: number;
  subTotal: number;
  totalLiquidacion: number;
};

function redondear2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/** Días de vacaciones legales sugeridos según Art. 177 y Art. 180 C.T. */
export function diasVacacionesLegales(anios: number, meses: number): number {
  if (anios >= 5) return 18;
  if (anios >= 1) return 14;
  if (meses >= 11) return 12;
  if (meses >= 10) return 11;
  if (meses >= 9) return 10;
  if (meses >= 8) return 9;
  if (meses >= 7) return 8;
  if (meses >= 6) return 7;
  if (meses >= 5) return 6;
  return 0;
}

export function calcularPrestacionesLaborales(
  input: CalculoPrestacionesInput,
): CalculoPrestacionesOutput {
  const factorDiario = 23.83;

  // 1) Sumatoria y promedios a partir de los 12 salarios mensuales o del salario base
  let sumatoriaSalarios = 0;
  let mesesConSalario = 0;
  let salarioPromedioMensual = 0;

  if (input.salariosMensuales && input.salariosMensuales.length > 0) {
    for (const fila of input.salariosMensuales) {
      const totalMes = Math.max(0, Number(fila.salario) || 0) + Math.max(0, Number(fila.comisiones) || 0);
      if (totalMes > 0) {
        sumatoriaSalarios += totalMes;
        mesesConSalario += 1;
      }
    }
    sumatoriaSalarios = redondear2(sumatoriaSalarios);
    salarioPromedioMensual =
      mesesConSalario > 0 ? redondear2(sumatoriaSalarios / mesesConSalario) : 0;
  } else {
    const base = Math.max(0, Number(input.salarioMensual) || 0);
    sumatoriaSalarios = redondear2(base * 12);
    mesesConSalario = base > 0 ? 12 : 0;
    salarioPromedioMensual = redondear2(base);
  }

  const salarioDiario = redondear2(salarioPromedioMensual / factorDiario);

  // 2) Antigüedad exacta (años, meses, días) usando fechas UTC para evitar desfases
  const parseUtc = (iso: string): Date => {
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  };

  const ingreso = parseUtc(input.fechaIngreso);
  const salida = parseUtc(input.fechaSalida);

  let anios = 0;
  let meses = 0;
  let dias = 0;

  if (salida >= ingreso) {
    anios = salida.getUTCFullYear() - ingreso.getUTCFullYear();
    meses = salida.getUTCMonth() - ingreso.getUTCMonth();
    dias = salida.getUTCDate() - ingreso.getUTCDate();

    if (dias < 0) {
      meses -= 1;
      const ultimoDiaMesAnterior = new Date(
        Date.UTC(salida.getUTCFullYear(), salida.getUTCMonth(), 0),
      ).getUTCDate();
      dias += ultimoDiaMesAnterior;
    }
    if (meses < 0) {
      anios -= 1;
      meses += 12;
    }
  }

  const mesesTotales = anios * 12 + meses + dias / 30;

  // 3) Preaviso (Art. 76)
  let diasPreaviso = 0;
  if (input.incluyePreaviso) {
    if (mesesTotales >= 3 && mesesTotales < 6) {
      diasPreaviso = 7;
    } else if (mesesTotales >= 6 && mesesTotales < 12) {
      diasPreaviso = 14;
    } else if (mesesTotales >= 12) {
      diasPreaviso = 28;
    }
  }
  const montoPreaviso = redondear2(diasPreaviso * salarioDiario);

  // 4) Auxilio de Cesantía (Art. 80 — criterio Ministerio de Trabajo RD)
  let diasCesantia = 0;
  if (input.incluyeCesantia) {
    if (anios === 0) {
      if (mesesTotales >= 3 && mesesTotales < 6) {
        diasCesantia = 6;
      } else if (mesesTotales >= 6 && mesesTotales < 12) {
        diasCesantia = 13;
      }
    } else if (anios >= 1 && anios < 5) {
      diasCesantia = anios * 21;
      if (meses >= 6) diasCesantia += 13;
      else if (meses >= 3) diasCesantia += 6;
    } else if (anios >= 5) {
      diasCesantia = anios * 23;
      if (meses >= 6) diasCesantia += 13;
      else if (meses >= 3) diasCesantia += 6;
    }
  }
  const montoCesantia = redondear2(diasCesantia * salarioDiario);

  // 5) Vacaciones (Art. 177 / Art. 180)
  const incluyeVacaciones = input.incluyeVacaciones ?? true;
  const diasVacacionesSugeridos = diasVacacionesLegales(anios, meses);
  const diasVacaciones = incluyeVacaciones
    ? Math.max(0, input.diasVacacionesPendientes ?? diasVacacionesSugeridos)
    : 0;
  const montoVacaciones = redondear2(diasVacaciones * salarioDiario);

  // 6) Salario de Navidad / Regalía Pascual (Art. 219 — proporcional al tiempo laborado en el año de salida)
  const incluyeRegalia = input.incluyeRegalia ?? true;
  let mesesRegalia = 0;
  let diasRegalia = 0;
  let montoRegaliaPascual = 0;

  if (incluyeRegalia && salida >= ingreso) {
    if (input.mesesTrabajadosEnAnio !== undefined) {
      mesesRegalia = Math.max(0, Math.min(12, input.mesesTrabajadosEnAnio));
      montoRegaliaPascual = redondear2((salarioPromedioMensual * mesesRegalia) / 12);
    } else {
      const inicioAnio = new Date(Date.UTC(salida.getUTCFullYear(), 0, 1));
      const desdeRegalia = ingreso > inicioAnio ? ingreso : inicioAnio;

      let mReg = salida.getUTCMonth() - desdeRegalia.getUTCMonth();
      let dReg = salida.getUTCDate() - desdeRegalia.getUTCDate() + 1;
      if (dReg < 0) {
        mReg -= 1;
        dReg += 30;
      }
      if (dReg >= 30) {
        mReg += 1;
        dReg -= 30;
      }
      mesesRegalia = Math.max(0, Math.min(12, mReg));
      diasRegalia = mesesRegalia === 12 ? 0 : Math.max(0, dReg);

      const proporcion = Math.min(1, (mesesRegalia + diasRegalia / 30) / 12);
      montoRegaliaPascual = redondear2(salarioPromedioMensual * proporcion);
    }
  }

  const subTotal = redondear2(montoPreaviso + montoCesantia + montoVacaciones);
  const totalLiquidacion = redondear2(subTotal + montoRegaliaPascual);

  return {
    antiguedadAnios: anios,
    antiguedadMeses: meses,
    antiguedadDias: dias,
    sumatoriaSalarios,
    mesesConSalario,
    salarioPromedioMensual,
    salarioDiario,
    diasPreaviso,
    montoPreaviso,
    diasCesantia,
    montoCesantia,
    diasVacacionesSugeridos,
    diasVacaciones,
    montoVacaciones,
    mesesRegalia,
    diasRegalia,
    montoRegaliaPascual,
    subTotal,
    totalLiquidacion,
  };
}
