/**
 * Generador del archivo plano posicional de ancho fijo para
 * TSS SUIR Plus — Autodeterminación Mensual (AM), República Dominicana.
 *
 * Estructura posicional oficial:
 *   - Cabecera: EAM + RNC (11) + MMYYYY (6)
 *   - Detalle:  D + 001 + TipoDoc(C/P) + Documento(25) + Nombres(50) +
 *               PrimerApellido(40) + SegundoApellido(40) + Sexo(1: M/F) +
 *               FechaNacimiento(8: DDMMYYYY) + SalarioSS(16) +
 *               AporteVoluntario(16) + SalarioISR(16) + OtrasRemuneraciones(16) +
 *               RncAgente(11) + RemunOtrosEmpleadores(16) + IngresosExentosISR(16) +
 *               SaldoFavor(16) + SalarioInfotep(16) + TipoIngreso(4)
 *   - Sumario:  S + TotalRegistrosArchivo(6, con ceros a la izquierda; incluye cabecera y sumario)
 */

export type LineaTssSuirInput = {
  documento: string;
  nombres: string;
  primerApellido: string;
  segundoApellido: string;
  sexo: "M" | "F";
  /** YYYY-MM-DD */
  fechaNacimiento: string | null;
  salarioCotizable: number;
  salarioIsr: number;
  otrasRemuneraciones?: number;
  ingresosExentosIsr?: number;
  salarioInfotep: number;
  tipoIngreso?: string;
};

/** Normaliza texto a mayúsculas ASCII (sin tildes ni diacríticos) y ajusta al ancho fijo exacto. */
function textoFijo(valor: string, largo: number): string {
  const limpio = valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  return limpio.slice(0, largo).padEnd(largo, " ");
}

/** Formatea un monto a 16 caracteres con ceros a la izquierda y 2 decimales (ej. 0000000060000.00). */
function montoFijo(valor: number): string {
  const seguro = Number.isFinite(valor) && valor > 0 ? valor : 0;
  return seguro.toFixed(2).padStart(16, "0");
}

/** Convierte YYYY-MM-DD → DDMMYYYY. */
function fechaNacimientoDdMmYyyy(iso: string | null): string | null {
  if (!iso) return null;
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return `${m[3]}${m[2]}${m[1]}`;
}

export function construirArchivoTssSuirPlus(params: {
  rncEntidad: string;
  anio: number;
  mes: number;
  lineas: LineaTssSuirInput[];
}): {
  nombreArchivo: string;
  contenido: string;
  totalRegistros: number;
  totalCotizable: number;
} {
  const rncLimpio = params.rncEntidad.replace(/\D/g, "") || "430123456";
  const rncFijo = rncLimpio.slice(0, 11).padEnd(11, " ");
  const mesStr = String(params.mes).padStart(2, "0");
  const anioStr = String(params.anio).padStart(4, "0");
  const periodoArchivo = `${anioStr}${mesStr}`;
  const periodoCabecera = `${mesStr}${anioStr}`;

  // Validar que todos los empleados tengan fecha de nacimiento registrada
  const sinNacimiento: string[] = [];
  for (const l of params.lineas) {
    if (!fechaNacimientoDdMmYyyy(l.fechaNacimiento)) {
      sinNacimiento.push(`${l.nombres} ${l.primerApellido}`.trim());
    }
  }
  if (sinNacimiento.length > 0) {
    throw new Error(
      `No se puede generar el archivo TSS SUIR Plus porque falta la fecha de nacimiento de: ${sinNacimiento.join(", ")}. Completa la fecha de nacimiento en el perfil de cada empleado.`,
    );
  }

  const filas: string[] = [];

  // 1) Cabecera EAM
  filas.push(`EAM${rncFijo}${periodoCabecera}`);

  // 2) Detalle D001...
  let totalCotizable = 0;
  for (const l of params.lineas) {
    const docLimpio = l.documento.trim().replace(/[\s-]+/g, "").toUpperCase();
    const tipoDoc = /^[0-9]{11}$/.test(docLimpio) ? "C" : "P";
    const docFijo = docLimpio.slice(0, 25).padEnd(25, " ");
    const nombresFijo = textoFijo(l.nombres, 50);
    const primerApFijo = textoFijo(l.primerApellido, 40);
    const segundoApFijo = textoFijo(l.segundoApellido, 40);
    const sexoFijo = l.sexo === "F" ? "F" : "M";
    const fechaNacFijo = fechaNacimientoDdMmYyyy(l.fechaNacimiento)!;

    const salSs = montoFijo(l.salarioCotizable);
    const aporteVol = montoFijo(0);
    const salIsr = montoFijo(l.salarioIsr);
    const otrasRem = montoFijo(l.otrasRemuneraciones ?? 0);
    const rncAgente = " ".repeat(11);
    const remOtrosEmp = montoFijo(0);
    const exentosIsr = montoFijo(l.ingresosExentosIsr ?? 0);
    const saldoFavor = montoFijo(0);
    const salInfotep = montoFijo(l.salarioInfotep);
    const tipoIngreso = (l.tipoIngreso ?? "0001").slice(0, 4).padStart(4, "0");

    filas.push(
      `D001${tipoDoc}${docFijo}${nombresFijo}${primerApFijo}${segundoApFijo}${sexoFijo}${fechaNacFijo}${salSs}${aporteVol}${salIsr}${otrasRem}${rncAgente}${remOtrosEmp}${exentosIsr}${saldoFavor}${salInfotep}${tipoIngreso}`,
    );

    totalCotizable += l.salarioCotizable;
  }

  // 3) Sumario S + conteo total de líneas del archivo (cabecera + detalles + sumario)
  const totalLineasArchivo = params.lineas.length + 2;
  filas.push(`S${String(totalLineasArchivo).padStart(6, "0")}`);

  return {
    nombreArchivo: `TSS_SUIR_${rncLimpio}_${periodoArchivo}.txt`,
    contenido: filas.join("\r\n"),
    totalRegistros: params.lineas.length,
    totalCotizable: Math.round(totalCotizable * 100) / 100,
  };
}
