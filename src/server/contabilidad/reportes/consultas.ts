import { consultar, consultarUna } from "@/lib/db";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import {
  listarPresupuestosGenerales,
  obtenerPresupuestoGeneral,
  obtenerResumenPresupuesto,
} from "@/server/contabilidad/presupuesto/consultas";

// ============================================================
// TIPOS: ESTADOS FINANCIEROS Y REPORTES ASFL
// ============================================================

export interface LineaCuentaBalance {
  id: string;
  codigo: string;
  nombre: string;
  tipo: "activo" | "pasivo" | "patrimonio";
  padreId: string | null;
  nivel: number;
  admiteMovimiento: boolean;
  saldo: number;
}

export interface GrupoBalance {
  titulo: string;
  subtotal: number;
  cuentas: LineaCuentaBalance[];
}

export interface BalanceGeneral {
  fechaCorte: string;
  activoCorriente: GrupoBalance;
  activoNoCorriente: GrupoBalance;
  totalActivos: number;
  pasivoCorriente: GrupoBalance;
  pasivoNoCorriente: GrupoBalance;
  totalPasivos: number;
  patrimonioSocial: GrupoBalance;
  superavitDeficitPeriodo: number;
  totalPatrimonio: number;
  diferenciaCuadre: number; // Activo - (Pasivo + Patrimonio) -> 0.00
  cuadrado: boolean;
}

export interface LineaCuentaActividades {
  id: string;
  codigo: string;
  nombre: string;
  padreId: string | null;
  nivel: number;
  admiteMovimiento: boolean;
  monto: number;
  sinRestricciones: number;
  conRestricciones: number;
}

export interface EstadoActividades {
  fechaDesde: string;
  fechaHasta: string;
  ingresos: {
    cuentas: LineaCuentaActividades[];
    total: number;
    totalSinRestricciones: number;
    totalConRestricciones: number;
  };
  gastos: {
    cuentas: LineaCuentaActividades[];
    total: number;
    totalSinRestricciones: number;
    totalConRestricciones: number;
  };
  superavitDeficitNeto: number;
  superavitSinRestricciones: number;
  superavitConRestricciones: number;
}

export interface FlujoEfectivoPartida {
  concepto: string;
  monto: number;
}

export interface EstadoFlujoEfectivo {
  fechaDesde: string;
  fechaHasta: string;
  actividadesOperativas: {
    superavitNeto: number;
    ajustesNoMonetarios: FlujoEfectivoPartida[];
    cambiosCapitalTrabajo: FlujoEfectivoPartida[];
    totalOperativo: number;
  };
  actividadesInversion: {
    partidas: FlujoEfectivoPartida[];
    totalInversion: number;
  };
  actividadesFinanciamiento: {
    partidas: FlujoEfectivoPartida[];
    totalFinanciamiento: number;
  };
  aumentoDisminucionNeta: number;
  saldoInicialEfectivo: number;
  saldoFinalEfectivo: number;
}

export interface ColumnaPatrimonio {
  noRestringido: number;
  temporalmenteRestringido: number;
  permanentementeRestringido: number;
  resultadosAcumulados: number;
  total: number;
}

export interface EstadoCambiosPatrimonio {
  ejercicio: number;
  saldoInicial: ColumnaPatrimonio;
  superavitEjercicio: ColumnaPatrimonio;
  aportesFondos: ColumnaPatrimonio;
  liberacionesFondos: ColumnaPatrimonio;
  saldoFinal: ColumnaPatrimonio;
}

export interface MovimientoMayor {
  asientoId: string;
  asientoNumero: number;
  fecha: string;
  concepto: string;
  centroCostoCodigo: string | null;
  centroCostoNombre: string | null;
  fondoCodigo: string | null;
  fondoNombre: string | null;
  debe: number;
  haber: number;
  saldoAcumulado: number;
}

export interface CuentaMayorAnalitico {
  cuentaId: string;
  codigo: string;
  nombre: string;
  tipo: string;
  saldoAnterior: number;
  totalDebe: number;
  totalHaber: number;
  saldoFinal: number;
  movimientos: MovimientoMayor[];
}

export interface MesProyeccionFlujo {
  anio: number;
  mes: number;
  mesNombre: string;
  saldoInicial: number;
  ingresosDonaciones: number;
  ingresosPromesas: number;
  otrosIngresos: number;
  totalEntradas: number;
  egresosNomina: number;
  egresosComprasComprometidas: number;
  egresosGastosFijos: number;
  totalSalidas: number;
  flujoNeto: number;
  saldoFinal: number;
}

export interface FlujoCajaProyectado {
  fechaInicio: string;
  saldoDisponibleActual: number;
  meses: MesProyeccionFlujo[];
}

export interface SnapshotFinanciero {
  id: string;
  tipo: string;
  ejercicio: number;
  mes: number | null;
  fechaCorte: string;
  titulo: string;
  datosJson: Record<string, unknown>;
  generadoPor: string;
  generadoPorNombre: string;
  generadoEn: string;
}

// ============================================================
// 1. ESTADO DE SITUACIÓN FINANCIERA (BALANCE GENERAL)
// ============================================================

export async function obtenerBalanceGeneral(filtros?: {
  fechaCorte?: string;
  centroCostoId?: string;
  fondoId?: string;
}): Promise<BalanceGeneral> {
  await requerirPermiso("contabilidad.leer");

  const fechaCorte = filtros?.fechaCorte ?? new Date().toISOString().slice(0, 10);

  // Consulta los saldos históricos acumulados de cada cuenta contable hasta fechaCorte
  const params: unknown[] = [fechaCorte];
  let filtroExtra = "";

  if (filtros?.centroCostoId) {
    params.push(filtros.centroCostoId);
    filtroExtra += ` AND al.centro_costo_id = $${params.length}`;
  }
  if (filtros?.fondoId) {
    params.push(filtros.fondoId);
    filtroExtra += ` AND al.fondo_id = $${params.length}`;
  }

  // Obtenemos todas las cuentas del catálogo y la agregación de movimientos válidos
  const filas = await consultar<{
    id: string;
    codigo: string;
    nombre: string;
    tipo: "activo" | "pasivo" | "patrimonio" | "ingreso" | "gasto";
    naturaleza?: "deudora" | "acreedora";
    es_compensatoria?: boolean;
    padre_id: string | null;
    admite_movimiento: boolean;
    total_debe: string;
    total_haber: string;
  }>(
    `SELECT
       c.id,
       c.codigo,
       c.nombre,
       c.tipo,
       coalesce(c.naturaleza, CASE WHEN c.tipo IN ('activo', 'gasto') THEN 'deudora' ELSE 'acreedora' END) AS naturaleza,
       coalesce(c.es_compensatoria, false) AS es_compensatoria,
       c.padre_id,
       c.admite_movimiento,
       -- FILTER: el LEFT JOIN al asiento no descarta la línea cuando su
       -- asiento no cumple (anulado, sin procesar, fuera de fecha); sin él,
       -- el balance sumaba todas las líneas de la historia.
       COALESCE(SUM(al.debe) FILTER (WHERE a.id IS NOT NULL), 0) AS total_debe,
       COALESCE(SUM(al.haber) FILTER (WHERE a.id IS NOT NULL), 0) AS total_haber
     FROM contabilidad.cuenta_contable c
     LEFT JOIN contabilidad.asiento_linea al ON al.cuenta_id = c.id
     LEFT JOIN contabilidad.asiento a ON a.id = al.asiento_id
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha <= $1
       ${filtroExtra}
     GROUP BY c.id, c.codigo, c.nombre, c.tipo, c.naturaleza, c.es_compensatoria, c.padre_id, c.admite_movimiento
     ORDER BY contabilidad.clave_codigo(c.codigo) ASC`,
    params,
  );

  // Mapeamos los saldos por cuenta según la naturaleza
  // Activos: saldo = debe - haber (o haber - debe si es complementaria como depreciación acumulada 1.2.09)
  // Pasivo y Patrimonio: saldo = haber - debe
  // Ingresos: haber - debe
  // Gastos: debe - haber
  let totalIngresos = 0;
  let totalGastos = 0;

  const cuentasProcesadas: (LineaCuentaBalance & { tipoCuenta: string })[] = [];

  for (const r of filas) {
    const debe = Number(r.total_debe);
    const haber = Number(r.total_haber);
    const nivel = r.codigo.split(".").length;

    if (r.tipo === "ingreso") {
      totalIngresos += (haber - debe);
      continue;
    }
    if (r.tipo === "gasto") {
      totalGastos += (debe - haber);
      continue;
    }

    let saldo = 0;
    if (r.tipo === "activo") {
      // Cuentas compensatorias/reguladoras de activo (ej. depreciación acumulada) restan en el activo
      if (r.es_compensatoria || r.naturaleza === "acreedora") {
        saldo = -(haber - debe); // Presentación negativa en activo
      } else {
        saldo = debe - haber;
      }
    } else {
      // Pasivo y Patrimonio: saldo acreedor
      saldo = haber - debe;
    }

    cuentasProcesadas.push({
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      tipo: r.tipo as "activo" | "pasivo" | "patrimonio",
      padreId: r.padre_id,
      nivel,
      admiteMovimiento: r.admite_movimiento,
      saldo: Number(saldo.toFixed(2)),
      tipoCuenta: r.tipo,
    });
  }

  // Agrupación de Activos. En el catálogo de la Fundación (0121):
  // 1.1 = Activos Corrientes (Cajas y Bancos 1.1.1, Inventario 1.1.2) y
  // 1.2 = Activos Fijos (Edificaciones, Mobiliario/Equipo y Otros Activos).
  const esActivoCorriente = (codigo: string) => /^1\.1(\.|$)/.test(codigo);
  const cuentasActivoCorriente = cuentasProcesadas.filter(
    (c) => c.tipoCuenta === "activo" && esActivoCorriente(c.codigo),
  );
  const cuentasActivoNoCorriente = cuentasProcesadas.filter(
    (c) => c.tipoCuenta === "activo" && !esActivoCorriente(c.codigo),
  );

  const subtotalActivoCorriente = cuentasActivoCorriente
    .filter((c) => c.admiteMovimiento)
    .reduce((acc, c) => acc + c.saldo, 0);

  const subtotalActivoNoCorriente = cuentasActivoNoCorriente
    .filter((c) => c.admiteMovimiento)
    .reduce((acc, c) => acc + c.saldo, 0);

  const totalActivos = Number((subtotalActivoCorriente + subtotalActivoNoCorriente).toFixed(2));

  // Agrupación de Pasivos
  const cuentasPasivoCorriente = cuentasProcesadas.filter(
    (c) => c.tipoCuenta === "pasivo" && (c.codigo.startsWith("2.1") || !c.codigo.startsWith("2.2")),
  );
  const cuentasPasivoNoCorriente = cuentasProcesadas.filter(
    (c) => c.tipoCuenta === "pasivo" && c.codigo.startsWith("2.2"),
  );

  const subtotalPasivoCorriente = cuentasPasivoCorriente
    .filter((c) => c.admiteMovimiento)
    .reduce((acc, c) => acc + c.saldo, 0);

  const subtotalPasivoNoCorriente = cuentasPasivoNoCorriente
    .filter((c) => c.admiteMovimiento)
    .reduce((acc, c) => acc + c.saldo, 0);

  const totalPasivos = Number((subtotalPasivoCorriente + subtotalPasivoNoCorriente).toFixed(2));

  // Agrupación de Patrimonio
  const cuentasPatrimonio = cuentasProcesadas.filter((c) => c.tipoCuenta === "patrimonio");
  const subtotalPatrimonioSocial = cuentasPatrimonio
    .filter((c) => c.admiteMovimiento)
    .reduce((acc, c) => acc + c.saldo, 0);

  // Superávit / Déficit del período en curso
  const superavitDeficitPeriodo = Number((totalIngresos - totalGastos).toFixed(2));
  const totalPatrimonio = Number((subtotalPatrimonioSocial + superavitDeficitPeriodo).toFixed(2));

  const diferenciaCuadre = Number((totalActivos - (totalPasivos + totalPatrimonio)).toFixed(2));
  const cuadrado = Math.abs(diferenciaCuadre) < 0.01;

  return {
    fechaCorte,
    activoCorriente: {
      titulo: "Activo Corriente",
      subtotal: Number(subtotalActivoCorriente.toFixed(2)),
      cuentas: cuentasActivoCorriente,
    },
    activoNoCorriente: {
      titulo: "Activo No Corriente",
      subtotal: Number(subtotalActivoNoCorriente.toFixed(2)),
      cuentas: cuentasActivoNoCorriente,
    },
    totalActivos,
    pasivoCorriente: {
      titulo: "Pasivo Corriente",
      subtotal: Number(subtotalPasivoCorriente.toFixed(2)),
      cuentas: cuentasPasivoCorriente,
    },
    pasivoNoCorriente: {
      titulo: "Pasivo No Corriente",
      subtotal: Number(subtotalPasivoNoCorriente.toFixed(2)),
      cuentas: cuentasPasivoNoCorriente,
    },
    totalPasivos,
    patrimonioSocial: {
      titulo: "Patrimonio y Fondos",
      subtotal: Number(subtotalPatrimonioSocial.toFixed(2)),
      cuentas: cuentasPatrimonio,
    },
    superavitDeficitPeriodo,
    totalPatrimonio,
    diferenciaCuadre,
    cuadrado,
  };
}

// ============================================================
// 2. ESTADO DE ACTIVIDADES (RESULTADOS ASFL LEY 122-05)
// ============================================================

export async function obtenerEstadoActividades(filtros?: {
  fechaDesde?: string;
  fechaHasta?: string;
  centroCostoId?: string;
  fondoId?: string;
}): Promise<EstadoActividades> {
  await requerirPermiso("contabilidad.leer");

  const anioActual = new Date().getFullYear();
  const fechaDesde = filtros?.fechaDesde ?? `${anioActual}-01-01`;
  const fechaHasta = filtros?.fechaHasta ?? new Date().toISOString().slice(0, 10);

  const params: unknown[] = [fechaDesde, fechaHasta];
  let filtroExtra = "";

  if (filtros?.centroCostoId) {
    params.push(filtros.centroCostoId);
    filtroExtra += ` AND al.centro_costo_id = $${params.length}`;
  }
  if (filtros?.fondoId) {
    params.push(filtros.fondoId);
    filtroExtra += ` AND al.fondo_id = $${params.length}`;
  }

  const filas = await consultar<{
    id: string;
    codigo: string;
    nombre: string;
    tipo: "ingreso" | "gasto";
    padre_id: string | null;
    admite_movimiento: boolean;
    tipo_restriccion: string | null;
    debe: string;
    haber: string;
  }>(
    `SELECT
       c.id,
       c.codigo,
       c.nombre,
       c.tipo,
       c.padre_id,
       c.admite_movimiento,
       f.tipo_restriccion,
       COALESCE(SUM(al.debe), 0) AS debe,
       COALESCE(SUM(al.haber), 0) AS haber
     FROM contabilidad.cuenta_contable c
     JOIN contabilidad.asiento_linea al ON al.cuenta_id = c.id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     LEFT JOIN contabilidad.fondo f ON f.id = al.fondo_id
     WHERE c.tipo IN ('ingreso', 'gasto')
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha BETWEEN $1 AND $2
       ${filtroExtra}
     GROUP BY c.id, c.codigo, c.nombre, c.tipo, c.padre_id, c.admite_movimiento, f.tipo_restriccion
     ORDER BY contabilidad.clave_codigo(c.codigo) ASC`,
    params,
  );

  // Consolidamos por cuenta contable sumando desglose por restricción
  const mapaIngresos = new Map<string, LineaCuentaActividades>();
  const mapaGastos = new Map<string, LineaCuentaActividades>();

  let totalIngresos = 0;
  let totalIngresosSin = 0;
  let totalIngresosCon = 0;

  let totalGastos = 0;
  let totalGastosSin = 0;
  let totalGastosCon = 0;

  for (const r of filas) {
    const debe = Number(r.debe);
    const haber = Number(r.haber);
    const nivel = r.codigo.split(".").length;
    const esRestringido = r.tipo_restriccion && r.tipo_restriccion !== "no_restringido";

    if (r.tipo === "ingreso") {
      const monto = haber - debe;
      totalIngresos += monto;
      if (esRestringido) totalIngresosCon += monto;
      else totalIngresosSin += monto;

      const existente = mapaIngresos.get(r.codigo);
      if (existente) {
        existente.monto += monto;
        if (esRestringido) existente.conRestricciones += monto;
        else existente.sinRestricciones += monto;
      } else {
        mapaIngresos.set(r.codigo, {
          id: r.id,
          codigo: r.codigo,
          nombre: r.nombre,
          padreId: r.padre_id,
          nivel,
          admiteMovimiento: r.admite_movimiento,
          monto,
          sinRestricciones: esRestringido ? 0 : monto,
          conRestricciones: esRestringido ? monto : 0,
        });
      }
    } else {
      const monto = debe - haber;
      totalGastos += monto;
      if (esRestringido) totalGastosCon += monto;
      else totalGastosSin += monto;

      const existente = mapaGastos.get(r.codigo);
      if (existente) {
        existente.monto += monto;
        if (esRestringido) existente.conRestricciones += monto;
        else existente.sinRestricciones += monto;
      } else {
        mapaGastos.set(r.codigo, {
          id: r.id,
          codigo: r.codigo,
          nombre: r.nombre,
          padreId: r.padre_id,
          nivel,
          admiteMovimiento: r.admite_movimiento,
          monto,
          sinRestricciones: esRestringido ? 0 : monto,
          conRestricciones: esRestringido ? monto : 0,
        });
      }
    }
  }

  const superavitDeficitNeto = Number((totalIngresos - totalGastos).toFixed(2));
  const superavitSinRestricciones = Number((totalIngresosSin - totalGastosSin).toFixed(2));
  const superavitConRestricciones = Number((totalIngresosCon - totalGastosCon).toFixed(2));

  return {
    fechaDesde,
    fechaHasta,
    ingresos: {
      cuentas: Array.from(mapaIngresos.values()),
      total: Number(totalIngresos.toFixed(2)),
      totalSinRestricciones: Number(totalIngresosSin.toFixed(2)),
      totalConRestricciones: Number(totalIngresosCon.toFixed(2)),
    },
    gastos: {
      cuentas: Array.from(mapaGastos.values()),
      total: Number(totalGastos.toFixed(2)),
      totalSinRestricciones: Number(totalGastosSin.toFixed(2)),
      totalConRestricciones: Number(totalGastosCon.toFixed(2)),
    },
    superavitDeficitNeto,
    superavitSinRestricciones,
    superavitConRestricciones,
  };
}

// ============================================================
// 3. ESTADO DE FLUJOS DE EFECTIVO (MÉTODO INDIRECTO)
// ============================================================

export async function obtenerEstadoFlujoEfectivo(filtros?: {
  fechaDesde?: string;
  fechaHasta?: string;
}): Promise<EstadoFlujoEfectivo> {
  await requerirPermiso("contabilidad.leer");

  const anioActual = new Date().getFullYear();
  const fechaDesde = filtros?.fechaDesde ?? `${anioActual}-01-01`;
  const fechaHasta = filtros?.fechaHasta ?? new Date().toISOString().slice(0, 10);

  // 1. Superávit / Déficit neto del período
  const actividades = await obtenerEstadoActividades({ fechaDesde, fechaHasta });
  const superavitNeto = actividades.superavitDeficitNeto;

  // 2. Cambios en capital de trabajo. El catálogo vigente no tiene cuentas de
  // depreciación, cuentas por cobrar ni inventarios, así que esas partidas
  // no existen (no se pueden contabilizar) y no se muestran como ceros
  // inventados. Quedan las cuentas por pagar (2.1) y las retenciones de
  // nómina (2.3).
  const filaVariaciones = await consultarUna<{
    delta_cxp: string;
    delta_nomina: string;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN c.codigo ~ '^2\\.1(\\.|$)' THEN (al.haber - al.debe) ELSE 0 END), 0) AS delta_cxp,
       COALESCE(SUM(CASE WHEN c.codigo ~ '^2\\.3(\\.|$)' THEN (al.haber - al.debe) ELSE 0 END), 0) AS delta_nomina
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha BETWEEN $1 AND $2`,
    [fechaDesde, fechaHasta],
  );

  const deltaCxp = Number(filaVariaciones?.delta_cxp ?? 0);   // Si sube CxP, retiene efectivo (suma)
  const deltaNomina = Number(filaVariaciones?.delta_nomina ?? 0);

  const ajustesNoMonetarios: FlujoEfectivoPartida[] = [];

  const cambiosCapitalTrabajo: FlujoEfectivoPartida[] = [
    { concepto: "Variación en cuentas por pagar", monto: Number(deltaCxp.toFixed(2)) },
    { concepto: "Variación en retenciones de nómina por pagar", monto: Number(deltaNomina.toFixed(2)) },
  ];

  const totalCapitalTrabajo = deltaCxp + deltaNomina;
  const totalOperativo = Number((superavitNeto + totalCapitalTrabajo).toFixed(2));

  // 4. Actividades de Inversión: compras de activo fijo (edificios 1.3 y mobiliario/equipo 1.4)
  const filaInversion = await consultarUna<{ compras_activo: string }>(
    `SELECT COALESCE(SUM(al.debe - al.haber), 0) AS compras_activo
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE c.codigo ~ '^1\\.[34](\\.|$)'
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha BETWEEN $1 AND $2`,
    [fechaDesde, fechaHasta],
  );
  const comprasActivo = -Number(filaInversion?.compras_activo ?? 0);
  const totalInversion = Number(comprasActivo.toFixed(2));

  // 5. Actividades de Financiamiento: aportes recibidos directamente a patrimonio o fondos restringidos
  const totalFinanciamiento = 0; // En ASFL todas las donaciones entran por el Estado de Actividades

  // 6. Saldos de efectivo inicial y final (Efectivo 1.1 y Bancos 1.2)
  const filaSaldosEfectivo = await consultarUna<{
    saldo_inicial: string;
    movimiento_neto: string;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN a.fecha < $1 THEN (al.debe - al.haber) ELSE 0 END), 0) AS saldo_inicial,
       COALESCE(SUM(CASE WHEN a.fecha BETWEEN $1 AND $2 THEN (al.debe - al.haber) ELSE 0 END), 0) AS movimiento_neto
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE c.codigo ~ '^1\\.[12](\\.|$)'
       AND a.anulado = false AND a.procesado_en IS NOT NULL`,
    [fechaDesde, fechaHasta],
  );

  const saldoInicialEfectivo = Number(filaSaldosEfectivo?.saldo_inicial ?? 0);
  const aumentoDisminucionNeta = Number((totalOperativo + totalInversion + totalFinanciamiento).toFixed(2));
  const saldoFinalEfectivo = Number((saldoInicialEfectivo + aumentoDisminucionNeta).toFixed(2));

  return {
    fechaDesde,
    fechaHasta,
    actividadesOperativas: {
      superavitNeto: Number(superavitNeto.toFixed(2)),
      ajustesNoMonetarios,
      cambiosCapitalTrabajo,
      totalOperativo,
    },
    actividadesInversion: {
      partidas: [
        { concepto: "Adquisición de mobiliario, equipos y mejoras", monto: totalInversion },
      ],
      totalInversion,
    },
    actividadesFinanciamiento: {
      partidas: [
        { concepto: "Aportes institucionales directos a capital de fondos", monto: 0 },
      ],
      totalFinanciamiento,
    },
    aumentoDisminucionNeta,
    saldoInicialEfectivo: Number(saldoInicialEfectivo.toFixed(2)),
    saldoFinalEfectivo,
  };
}

// ============================================================
// 4. ESTADO DE CAMBIOS EN EL PATRIMONIO / FONDOS
// ============================================================

export async function obtenerEstadoCambiosPatrimonio(filtros?: {
  ejercicio?: number;
}): Promise<EstadoCambiosPatrimonio> {
  await requerirPermiso("contabilidad.leer");

  const ejercicio = filtros?.ejercicio ?? new Date().getFullYear();
  const fechaDesde = `${ejercicio}-01-01`;
  const fechaHasta = `${ejercicio}-12-31`;

  // Saldos acumulados antes del ejercicio (3.1.1 Beneficios/Pérdidas de Ejercicios Anteriores)
  const filaInicial = await consultarUna<{ acumulado_historico: string }>(
    `SELECT COALESCE(SUM(al.haber - al.debe), 0) AS acumulado_historico
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE c.codigo = '3.1.1'
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha < $1`,
    [fechaDesde],
  );
  const resAcumuladosInicial = Number(filaInicial?.acumulado_historico ?? 0);

  // Superávit del período por tipo de restricción
  const actividades = await obtenerEstadoActividades({ fechaDesde, fechaHasta });

  // Fondos liberados en el período (traslado de temporal a no restringido)
  const filaLiberaciones = await consultarUna<{ total_liberado: string }>(
    `SELECT COALESCE(SUM(monto_liberado), 0) AS total_liberado
     FROM contabilidad.fondo_liberacion
     WHERE fecha_liberacion BETWEEN $1 AND $2`,
    [fechaDesde, fechaHasta],
  );
  const totalLiberado = Number(filaLiberaciones?.total_liberado ?? 0);

  const saldoInicial: ColumnaPatrimonio = {
    noRestringido: 0,
    temporalmenteRestringido: 0,
    permanentementeRestringido: 0,
    resultadosAcumulados: resAcumuladosInicial,
    total: resAcumuladosInicial,
  };

  const superavitEjercicio: ColumnaPatrimonio = {
    noRestringido: actividades.superavitSinRestricciones,
    temporalmenteRestringido: actividades.superavitConRestricciones,
    permanentementeRestringido: 0,
    resultadosAcumulados: 0,
    total: actividades.superavitDeficitNeto,
  };

  const liberacionesFondos: ColumnaPatrimonio = {
    noRestringido: totalLiberado,
    temporalmenteRestringido: -totalLiberado,
    permanentementeRestringido: 0,
    resultadosAcumulados: 0,
    total: 0,
  };

  const aportesFondos: ColumnaPatrimonio = {
    noRestringido: 0,
    temporalmenteRestringido: 0,
    permanentementeRestringido: 0,
    resultadosAcumulados: 0,
    total: 0,
  };

  const saldoFinal: ColumnaPatrimonio = {
    noRestringido: Number((saldoInicial.noRestringido + superavitEjercicio.noRestringido + liberacionesFondos.noRestringido).toFixed(2)),
    temporalmenteRestringido: Number((saldoInicial.temporalmenteRestringido + superavitEjercicio.temporalmenteRestringido + liberacionesFondos.temporalmenteRestringido).toFixed(2)),
    permanentementeRestringido: 0,
    resultadosAcumulados: Number((saldoInicial.resultadosAcumulados).toFixed(2)),
    total: Number((saldoInicial.total + superavitEjercicio.total).toFixed(2)),
  };

  return {
    ejercicio,
    saldoInicial,
    superavitEjercicio,
    aportesFondos,
    liberacionesFondos,
    saldoFinal,
  };
}

// ============================================================
// 5. MAYOR GENERAL ANALÍTICO FILTRABLE
// ============================================================

export async function obtenerMayorAnalitico(filtros: {
  cuentaId?: string;
  codigoCuenta?: string;
  fechaDesde?: string;
  fechaHasta?: string;
  centroCostoId?: string;
  fondoId?: string;
}): Promise<CuentaMayorAnalitico[]> {
  await requerirPermiso("contabilidad.leer");

  const anioActual = claveDia().slice(0, 4);
  const fechaDesde = filtros.fechaDesde ?? `${anioActual}-01-01`;
  const fechaHasta = filtros.fechaHasta ?? claveDia();

  // Filtro de cuentas a incluir
  let filtroCuenta = "";
  const params: unknown[] = [fechaDesde, fechaHasta];

  if (filtros.cuentaId) {
    params.push(filtros.cuentaId);
    filtroCuenta = ` AND c.id = $${params.length}`;
  } else if (filtros.codigoCuenta) {
    params.push(`${filtros.codigoCuenta}%`);
    filtroCuenta = ` AND c.codigo LIKE $${params.length}`;
  }

  // 1. Obtener las cuentas con movimiento
  const cuentas = await consultar<{
    id: string;
    codigo: string;
    nombre: string;
    tipo: string;
  }>(
    // Sin DISTINCT (no hay joins que dupliquen filas y Postgres exige que el ORDER BY esté en la lista) y con el
    // parámetro del filtro renumerado: esta consulta recibe solo ese valor, no las fechas.
    `SELECT c.id, c.codigo, c.nombre, c.tipo
     FROM contabilidad.cuenta_contable c
     WHERE c.admite_movimiento = true
       ${filtroCuenta.replace("$3", "$1")}
     ORDER BY contabilidad.clave_codigo(c.codigo) ASC`,
    filtroCuenta ? [params[2]] : [],
  );

  const resultado: CuentaMayorAnalitico[] = [];

  // Dos consultas para todo el catálogo. Antes eran dos POR CUENTA, una detrás de otra, y la página no llegaba a abrir.
  const ids = cuentas.map((c) => c.id);
  const paramsMov: unknown[] = [ids, fechaDesde, fechaHasta];
  let extraMov = "";
  if (filtros.centroCostoId) {
    paramsMov.push(filtros.centroCostoId);
    extraMov += ` AND al.centro_costo_id = $${paramsMov.length}`;
  }
  if (filtros.fondoId) {
    paramsMov.push(filtros.fondoId);
    extraMov += ` AND al.fondo_id = $${paramsMov.length}`;
  }

  const [saldos, movimientos] = await Promise.all([
    consultar<{ cuenta_id: string; saldo_ant: string }>(
      `SELECT al.cuenta_id,
              SUM(CASE WHEN c.tipo IN ('activo', 'gasto') THEN al.debe - al.haber ELSE al.haber - al.debe END) AS saldo_ant
       FROM contabilidad.asiento_linea al
       JOIN contabilidad.asiento a ON a.id = al.asiento_id
       JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
       WHERE al.cuenta_id = ANY($1::uuid[])
         AND a.anulado = false AND a.procesado_en IS NOT NULL
         AND a.fecha < $2
       GROUP BY al.cuenta_id`,
      [ids, fechaDesde],
    ),
    consultar<{
      cuenta_id: string;
      asiento_id: string;
      numero: number;
      fecha: string;
      concepto: string;
      linea_descripcion: string | null;
      cc_codigo: string | null;
      cc_nombre: string | null;
      fnd_codigo: string | null;
      fnd_nombre: string | null;
      debe: string;
      haber: string;
    }>(
      `SELECT
         al.cuenta_id,
         a.id AS asiento_id,
         a.numero,
         a.fecha::text,
         COALESCE(al.descripcion, a.concepto) AS concepto,
         cc.codigo AS cc_codigo,
         cc.nombre AS cc_nombre,
         f.codigo AS fnd_codigo,
         f.nombre AS fnd_nombre,
         al.debe,
         al.haber
       FROM contabilidad.asiento_linea al
       JOIN contabilidad.asiento a ON a.id = al.asiento_id
       LEFT JOIN contabilidad.centro_costo cc ON cc.id = al.centro_costo_id
       LEFT JOIN contabilidad.fondo f ON f.id = al.fondo_id
       WHERE al.cuenta_id = ANY($1::uuid[])
         AND a.anulado = false AND a.procesado_en IS NOT NULL
         AND a.fecha BETWEEN $2 AND $3
         ${extraMov}
       ORDER BY a.fecha ASC, a.numero ASC`,
      paramsMov,
    ),
  ]);
  const saldoDe = new Map(saldos.map((f) => [f.cuenta_id, Number(f.saldo_ant)]));
  const movimientosDe = Map.groupBy(movimientos, (f) => f.cuenta_id);

  for (const c of cuentas) {
    const saldoAnterior = saldoDe.get(c.id) ?? 0;
    const movs = movimientosDe.get(c.id) ?? [];
    let saldoAcumulado = saldoAnterior;
    let totalDebe = 0;
    let totalHaber = 0;

    const movimientosMapeados: MovimientoMayor[] = [];
    for (const m of movs) {
      const debe = Number(m.debe);
      const haber = Number(m.haber);
      totalDebe += debe;
      totalHaber += haber;

      if (c.tipo === "activo" || c.tipo === "gasto") {
        saldoAcumulado += (debe - haber);
      } else {
        saldoAcumulado += (haber - debe);
      }

      movimientosMapeados.push({
        asientoId: m.asiento_id,
        asientoNumero: m.numero,
        fecha: m.fecha,
        concepto: m.concepto,
        centroCostoCodigo: m.cc_codigo,
        centroCostoNombre: m.cc_nombre,
        fondoCodigo: m.fnd_codigo,
        fondoNombre: m.fnd_nombre,
        debe,
        haber,
        saldoAcumulado: Number(saldoAcumulado.toFixed(2)),
      });
    }

    // Solo agregamos cuentas que tengan saldo anterior o movimientos
    if (Math.abs(saldoAnterior) > 0.001 || movimientosMapeados.length > 0) {
      resultado.push({
        cuentaId: c.id,
        codigo: c.codigo,
        nombre: c.nombre,
        tipo: c.tipo,
        saldoAnterior: Number(saldoAnterior.toFixed(2)),
        totalDebe: Number(totalDebe.toFixed(2)),
        totalHaber: Number(totalHaber.toFixed(2)),
        saldoFinal: Number(saldoAcumulado.toFixed(2)),
        movimientos: movimientosMapeados,
      });
    }
  }

  return resultado;
}

// ============================================================
// 6. FLUJO DE CAJA PROYECTADO (CASH FLOW A 3 - 6 MESES)
// ============================================================

export async function obtenerFlujoCajaProyectado(filtros?: {
  mesesProyeccion?: number; // 3 a 6 meses
}): Promise<FlujoCajaProyectado> {
  await requerirPermiso("contabilidad.leer");

  const mesesTotal = Math.min(Math.max(filtros?.mesesProyeccion ?? 6, 3), 12);
  const fechaInicio = claveDia();

  // 1. Saldo actual disponible en cajas y bancos (1.1 y 1.2)
  const filaSaldo = await consultarUna<{ disponible: string }>(
    `SELECT COALESCE(SUM(al.debe - al.haber), 0) AS disponible
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE c.codigo ~ '^1\\.[12](\\.|$)'
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha <= $1`,
    [fechaInicio],
  );
  let saldoActual = Number(filaSaldo?.disponible ?? 0);

  // 2. Nómina estimada mensual (última nómina aprobada de empleados activos)
  const filaNominaEstimada = await consultarUna<{ total_neto: string }>(
    `SELECT COALESCE(SUM(salario_base), 0) AS total_neto
     FROM contabilidad.empleado
     WHERE estado = 'activo'`,
  );
  const gastoNominaMensual = Number(filaNominaEstimada?.total_neto ?? 0);

  // 3. Gastos fijos operativos recurrentes promedio (agua/luz/teléfono/internet 5.2.1.x y alquileres 5.2.3.1.x)
  const filaGastosFijos = await consultarUna<{ promedio_fijo: string }>(
    `SELECT COALESCE(SUM(al.debe - al.haber) / 3, 0) AS promedio_fijo
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE (c.codigo LIKE '5.2.1.%' OR c.codigo LIKE '5.2.3.1.%')
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha >= ((now() AT TIME ZONE 'America/Santo_Domingo')::date - INTERVAL '90 days')`,
  );
  const gastoFijoPromedio = Number(filaGastosFijos?.promedio_fijo ?? 0);

  // 4. Donaciones: el promedio mensual de lo recibido (4.1.x) en los mismos 90 días. Antes era un monto fijo inventado.
  const filaDonaciones = await consultarUna<{ promedio: string }>(
    `SELECT GREATEST(COALESCE(SUM(al.haber - al.debe) / 3, 0), 0) AS promedio
     FROM contabilidad.asiento_linea al
     JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
     JOIN contabilidad.asiento a ON a.id = al.asiento_id
     WHERE c.codigo LIKE '4.1.%'
       AND a.anulado = false AND a.procesado_en IS NOT NULL
       AND a.fecha >= ((now() AT TIME ZONE 'America/Santo_Domingo')::date - INTERVAL '90 days')
       AND a.fecha <= (now() AT TIME ZONE 'America/Santo_Domingo')::date`,
  );
  const ingresosDonaciones = Number(filaDonaciones?.promedio ?? 0);

  const nombresMeses = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  const [anioHoy, mesHoy] = fechaInicio.split("-").map(Number);
  const meses: MesProyeccionFlujo[] = [];

  const primerDia = `${fechaInicio.slice(0, 7)}-01`;
  const porMes = (tabla: "promesas" | "compras") =>
    consultar<{ mes: string; total: string }>(
      tabla === "promesas"
        ? // Solo lo que falta por cobrar: una cuota puede haberse abonado en parte.
          `SELECT to_char(fecha_vencimiento, 'YYYY-MM') AS mes, SUM(monto - monto_cobrado) AS total
             FROM contabilidad.promesa_cuota
            WHERE estado IN ('pendiente', 'vencida')
              AND fecha_vencimiento >= $1::date AND fecha_vencimiento < $1::date + make_interval(months => $2::int)
            GROUP BY 1`
        : `SELECT to_char(fecha, 'YYYY-MM') AS mes, SUM(total) AS total
             FROM contabilidad.orden_compra
            WHERE estado = 'aprobada'
              AND fecha >= $1::date AND fecha < $1::date + make_interval(months => $2::int)
            GROUP BY 1`,
      [primerDia, mesesTotal],
    );
  const [promesas, compras] = await Promise.all([porMes("promesas"), porMes("compras")]);
  const totalDe = (filas: { mes: string; total: string }[], mes: string) => Number(filas.find((f) => f.mes === mes)?.total ?? 0);

  for (let i = 0; i < mesesTotal; i++) {
    const d = new Date(anioHoy, mesHoy - 1 + i, 1);
    const anio = d.getFullYear();
    const mes = d.getMonth() + 1;
    const mesNombre = `${nombresMeses[mes - 1]} ${anio}`;

    const claveMes = `${anio}-${String(mes).padStart(2, "0")}`;
    const ingresosPromesas = totalDe(promesas, claveMes);
    const otrosIngresos = 0;
    const totalEntradas = ingresosPromesas + ingresosDonaciones + otrosIngresos;

    const egresosComprasComprometidas = totalDe(compras, claveMes);

    const egresosNomina = gastoNominaMensual;
    const egresosGastosFijos = gastoFijoPromedio;
    const totalSalidas = egresosNomina + egresosComprasComprometidas + egresosGastosFijos;

    const flujoNeto = totalEntradas - totalSalidas;
    const saldoInicialMes = saldoActual;
    const saldoFinalMes = saldoInicialMes + flujoNeto;
    saldoActual = saldoFinalMes;

    meses.push({
      anio,
      mes,
      mesNombre,
      saldoInicial: Number(saldoInicialMes.toFixed(2)),
      ingresosDonaciones: Number(ingresosDonaciones.toFixed(2)),
      ingresosPromesas: Number(ingresosPromesas.toFixed(2)),
      otrosIngresos: Number(otrosIngresos.toFixed(2)),
      totalEntradas: Number(totalEntradas.toFixed(2)),
      egresosNomina: Number(egresosNomina.toFixed(2)),
      egresosComprasComprometidas: Number(egresosComprasComprometidas.toFixed(2)),
      egresosGastosFijos: Number(egresosGastosFijos.toFixed(2)),
      totalSalidas: Number(totalSalidas.toFixed(2)),
      flujoNeto: Number(flujoNeto.toFixed(2)),
      saldoFinal: Number(saldoFinalMes.toFixed(2)),
    });
  }

  return {
    fechaInicio,
    saldoDisponibleActual: Number(Number(filaSaldo?.disponible ?? 0).toFixed(2)),
    meses,
  };
}

// ============================================================
// 7. SNAPSHOTS FINANCIEROS AUDITABLES
// ============================================================

export async function listarSnapshotsFinancieros(ejercicio?: number): Promise<SnapshotFinanciero[]> {
  await requerirPermiso("contabilidad.leer");

  const params: unknown[] = [];
  let where = "";

  if (ejercicio) {
    params.push(ejercicio);
    where = `WHERE s.ejercicio = $1`;
  }

  const filas = await consultar<{
    id: string;
    tipo: string;
    ejercicio: number;
    mes: number | null;
    fecha_corte: string;
    titulo: string;
    datos_json: Record<string, unknown>;
    generado_por: string;
    generado_por_nombre: string;
    generado_en: string;
  }>(
    `SELECT
       s.id,
       s.tipo,
       s.ejercicio,
       s.mes,
       s.fecha_corte::text,
       s.titulo,
       s.datos_json,
       s.generado_por,
       COALESCE(u.nombre, u.email) AS generado_por_nombre,
       s.generado_en::text
     FROM contabilidad.snapshot_financiero s
     JOIN public.usuario u ON u.id = s.generado_por
     ${where}
     ORDER BY s.generado_en DESC`,
    params,
  );

  return filas.map((r) => ({
    id: r.id,
    tipo: r.tipo,
    ejercicio: r.ejercicio,
    mes: r.mes,
    fechaCorte: r.fecha_corte,
    titulo: r.titulo,
    datosJson: r.datos_json,
    generadoPor: r.generado_por,
    generadoPorNombre: r.generado_por_nombre,
    generadoEn: r.generado_en,
  }));
}

// ============================================================
// 8. PANEL VISUAL DE GRÁFICOS CONTABLES (PRESUPUESTO, INGRESOS Y GASTOS)
// ============================================================

export type SerieMensualContable = {
  mes: number;
  ingreso: number;
  gasto: number;
};

export type ConcentracionCuentaContable = {
  nombre: string;
  monto: number;
};

export type ComparativaPresupuestoArea = {
  area: string;
  presupuestado: number;
  ejecutado: number;
};

export interface PanelGraficoContable {
  anio: number;
  presupuestoTitulo: string | null;
  totalIngresos: number;
  totalGastos: number;
  resultadoNeto: number;
  porMes: SerieMensualContable[];
  concentracionGastos: ConcentracionCuentaContable[];
  concentracionIngresos: ConcentracionCuentaContable[];
  gastosPresupuesto: {
    areas: ComparativaPresupuestoArea[];
    totalPresupuestado: number;
    totalEjecutado: number;
  };
  ingresosPresupuesto: {
    areas: ComparativaPresupuestoArea[];
    totalPresupuestado: number;
    totalEjecutado: number;
  };
}

const anioContablePorDefecto = (anioSolicitado?: number) =>
  anioSolicitado ?? (Number(claveDia().slice(0, 4)) || 2026);

const redondear2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Serie mensual ingreso vs gasto y totales acumulados del ejercicio. */
export async function obtenerMensualYGeneralContable(anioSolicitado?: number): Promise<{
  anio: number;
  totalIngresos: number;
  totalGastos: number;
  resultadoNeto: number;
  porMes: SerieMensualContable[];
}> {
  await requerirPermiso("contabilidad.leer");

  const anio = anioContablePorDefecto(anioSolicitado);
  const filasMes = await consultar<{ mes: number; tipo: "ingreso" | "gasto"; monto: number }>(
    `SELECT EXTRACT(MONTH FROM a.fecha)::int AS mes,
            c.tipo,
            COALESCE(SUM(CASE WHEN c.tipo = 'ingreso' THEN al.haber - al.debe ELSE al.debe - al.haber END), 0)::float8 AS monto
       FROM contabilidad.asiento a
       JOIN contabilidad.asiento_linea al ON al.asiento_id = a.id
       JOIN contabilidad.cuenta_contable c ON c.id = al.cuenta_id
      WHERE a.anulado = false
        AND EXTRACT(YEAR FROM a.fecha)::int = $1
        AND c.tipo IN ('ingreso', 'gasto')
      GROUP BY EXTRACT(MONTH FROM a.fecha)::int, c.tipo
      ORDER BY mes ASC`,
    [anio],
  );

  const porMesMap = new Map<number, { ingreso: number; gasto: number }>();
  for (let m = 1; m <= 12; m++) porMesMap.set(m, { ingreso: 0, gasto: 0 });

  for (const r of filasMes) {
    const slot = porMesMap.get(Number(r.mes));
    if (!slot) continue;
    const monto = redondear2(Number(r.monto) || 0);
    if (r.tipo === "ingreso") slot.ingreso = monto;
    else slot.gasto = monto;
  }

  const porMes: SerieMensualContable[] = Array.from(porMesMap.entries()).map(([mes, v]) => ({
    mes,
    ingreso: v.ingreso,
    gasto: v.gasto,
  }));

  const totalIngresos = redondear2(porMes.reduce((acc, m) => acc + m.ingreso, 0));
  const totalGastos = redondear2(porMes.reduce((acc, m) => acc + m.gasto, 0));

  return {
    anio,
    totalIngresos,
    totalGastos,
    resultadoNeto: redondear2(totalIngresos - totalGastos),
    porMes,
  };
}

/**
 * Concentración por cuenta contable (`ingreso` o `gasto`): selecciona únicamente
 * `c.nombre` sin código/número de cuenta.
 */
export async function obtenerConcentracionCuentasContable(
  tipo: "ingreso" | "gasto",
  anioSolicitado?: number,
): Promise<{ anio: number; cuentas: ConcentracionCuentaContable[] }> {
  await requerirPermiso("contabilidad.leer");

  const anio = anioContablePorDefecto(anioSolicitado);
  const signo = tipo === "ingreso" ? "al.haber - al.debe" : "al.debe - al.haber";
  // Solo `c.nombre` (sin `c.codigo`): la concentración muestra únicamente nombres de cuenta.
  const filas = await consultar<{ nombre: string; monto: number }>(
    `SELECT c.nombre,
            COALESCE(SUM(${signo}), 0)::float8 AS monto
       FROM contabilidad.cuenta_contable c
       JOIN contabilidad.asiento_linea al ON al.cuenta_id = c.id
       JOIN contabilidad.asiento a ON a.id = al.asiento_id
      WHERE a.anulado = false
        AND EXTRACT(YEAR FROM a.fecha)::int = $1
        AND c.tipo = $2
        AND c.admite_movimiento = true
      GROUP BY c.id, c.nombre
     HAVING COALESCE(SUM(${signo}), 0) > 0
      ORDER BY monto DESC
      LIMIT 10`,
    [anio, tipo],
  );

  return {
    anio,
    cuentas: filas.map((c) => ({ nombre: c.nombre, monto: redondear2(Number(c.monto) || 0) })),
  };
}

/** Comparativa presupuesto vs ejecutado por área para gastos e ingresos. */
export async function obtenerPresupuestosGraficoContable(
  anioSolicitado?: number,
  generalIdSolicitado?: string,
): Promise<{
  presupuestoTitulo: string | null;
  gastosPresupuesto: PanelGraficoContable["gastosPresupuesto"];
  ingresosPresupuesto: PanelGraficoContable["ingresosPresupuesto"];
}> {
  await requerirPermiso("contabilidad.leer");

  const anio = anioContablePorDefecto(anioSolicitado);
  const generalAnio = generalIdSolicitado
    ? await obtenerPresupuestoGeneral(generalIdSolicitado)
    : await listarPresupuestosGenerales().then(
        (lista) => lista.find((g) => g.anio === anio) ?? lista[0] ?? null,
      );

  const [resumenGasto, resumenIngreso] = generalAnio
    ? await Promise.all([
        generalAnio.presupuestoGastoId
          ? obtenerResumenPresupuesto(generalAnio.id, "gasto")
          : Promise.resolve(null),
        generalAnio.presupuestoIngresoId
          ? obtenerResumenPresupuesto(generalAnio.id, "ingreso")
          : Promise.resolve(null),
      ])
    : [null, null];

  const aAreas = (
    resumen: Awaited<ReturnType<typeof obtenerResumenPresupuesto>>,
  ): PanelGraficoContable["gastosPresupuesto"] => ({
    areas: (resumen?.areas ?? []).map((a) => ({
      area: a.area,
      presupuestado: a.totalPresupuestado,
      ejecutado: a.totalEjecutado,
    })),
    totalPresupuestado: resumen?.totalPresupuestado ?? 0,
    totalEjecutado: resumen?.totalEjecutado ?? 0,
  });

  return {
    presupuestoTitulo: generalAnio ? `${generalAnio.titulo} (${generalAnio.anio})` : null,
    gastosPresupuesto: aAreas(resumenGasto),
    ingresosPresupuesto: aAreas(resumenIngreso),
  };
}

/**
 * Datos consolidados del año contable para los 6 gráficos ejecutivos:
 * presupuesto vs ejecutado (gastos e ingresos), comparativa general ingreso vs gasto,
 * concentración por cuenta contable (solo nombres, sin número/código de cuenta)
 * y serie mensual de ingresos vs gastos.
 */
export async function obtenerPanelGraficoContable(
  anioSolicitado?: number,
  generalIdSolicitado?: string,
): Promise<PanelGraficoContable> {
  await requerirPermiso("contabilidad.leer");

  const anio = anioContablePorDefecto(anioSolicitado);
  const [mensual, gastos, ingresos, presupuestos] = await Promise.all([
    obtenerMensualYGeneralContable(anio),
    obtenerConcentracionCuentasContable("gasto", anio),
    obtenerConcentracionCuentasContable("ingreso", anio),
    obtenerPresupuestosGraficoContable(anio, generalIdSolicitado),
  ]);

  return {
    anio,
    presupuestoTitulo: presupuestos.presupuestoTitulo,
    totalIngresos: mensual.totalIngresos,
    totalGastos: mensual.totalGastos,
    resultadoNeto: mensual.resultadoNeto,
    porMes: mensual.porMes,
    concentracionGastos: gastos.cuentas,
    concentracionIngresos: ingresos.cuentas,
    gastosPresupuesto: presupuestos.gastosPresupuesto,
    ingresosPresupuesto: presupuestos.ingresosPresupuesto,
  };
}
