import { CODIGOS_TESORERIA } from "@/lib/contabilidad/codigos/grupo-tesoreria";
import { CODIGOS_PROVEEDORES } from "@/lib/contabilidad/codigos/grupo-proveedores";
import { CODIGOS_PATRIMONIO } from "@/lib/contabilidad/codigos/grupo-patrimonio";
import { CODIGOS_OPERACIONES } from "@/lib/contabilidad/codigos/grupo-operaciones";

/**
 * Códigos de transacción: un código por cada proceso contable que genera
 * líneas de asiento (p. ej. «AFP del empleado por pagar» de la nómina).
 *
 * POR QUÉ existen: así un módulo dice «esto es AFP del empleado por pagar»
 * y no «cárgalo a la 2.3.1». La contadora asigna cada código a una cuenta
 * desde Configuración contable y el asiento sale solo, con la cuenta y el
 * lado (débito o crédito) que ella configuró. Los códigos se crean AQUÍ, en
 * código; lo que se configura en pantalla es su naturaleza y su cuenta.
 *
 * ── Cómo agregar un código nuevo ─────────────────────────────────────────
 *  1. Si el módulo es nuevo, añade su clave a `ModuloCodigo` y su etiqueta
 *     (es/en) en `ETIQUETA_MODULO`.
 *  2. Añade UNA entrada a `CODIGOS_TRANSACCION` (copia la de al lado):
 *     `codigo` en MAYÚSCULAS_CON_GUION_BAJO y nunca cambia después, `proceso`
 *     corto, `nombre` y `ayuda` en es/en y la `naturaleza` por defecto.
 *  3. Úsalo donde se arma el asiento: `construirLineasPorCodigo(cliente,
 *     [{ codigo: "MI_CODIGO", monto, descripcion }])`
 *     (src/server/contabilidad/codigos-transaccion/asiento.ts).
 *  4. Corre `npx tsx scripts/probar-codigos-transaccion.ts`. No hace falta
 *     migración ni tocar messages/*.json: el código aparece solo en la
 *     pantalla, sin cuenta, hasta que se la asignen en el Catálogo.
 * ─────────────────────────────────────────────────────────────────────────
 */

export type NaturalezaCodigo = "debito" | "credito";
export type EfectoCodigo = "aumenta" | "disminuye";

/**
 * Efecto contable natural de un movimiento (débito o crédito) sobre una cuenta:
 *   · Activos y gastos (naturaleza deudora): aumentan por débito, disminuyen por crédito.
 *   · Pasivos, patrimonio e ingresos (naturaleza acreedora): disminuyen por débito, aumentan por crédito.
 * Sin cuenta asignada (ni naturaleza explícita), parte en "aumenta".
 */
export function efectoNaturalCuenta(
  lado: NaturalezaCodigo,
  cuenta?: { tipo?: string | null; naturaleza?: string | null; esCompensatoria?: boolean | null } | null,
): EfectoCodigo {
  if (!cuenta) return "aumenta";
  const esDeudora =
    cuenta.esCompensatoria
      ? cuenta.naturaleza === "deudora"
      : cuenta.naturaleza === "deudora" || cuenta.naturaleza === "acreedora"
        ? cuenta.naturaleza === "deudora"
        : cuenta.tipo === "activo" || cuenta.tipo === "gasto";
  return (esDeudora && lado === "debito") || (!esDeudora && lado === "credito")
    ? "aumenta"
    : "disminuye";
}

/** Módulos que tienen códigos. Para sumar uno, añade aquí y en ETIQUETA_MODULO. */
export type ModuloCodigo =
  | "nomina"
  | "bancos"
  | "cajas"
  | "recibos"
  | "proveedores"
  | "donaciones"
  | "fondos"
  | "cierre"
  | "inventario"
  | "activos_fijos"
  | "calculadoras";

export type TextoBilingue = { es: string; en: string };

export type DefinicionCodigo = {
  /** Clave estable: la guarda la base; renombrarla dejaría la configuración huérfana. */
  codigo: string;
  modulo: ModuloCodigo;
  /** Proceso dentro del módulo, en minúsculas (`afp_empleado`). */
  proceso: string;
  nombre: TextoBilingue;
  /** Cuándo se usa; se ve como ayuda en pantalla. */
  ayuda: TextoBilingue;
  /** Lado que usa mientras nadie lo configure en pantalla. */
  naturaleza: NaturalezaCodigo;
};

/** Orden de los módulos en pantalla y su etiqueta. */
export const ETIQUETA_MODULO: Record<ModuloCodigo, TextoBilingue> = {
  nomina: { es: "Nómina", en: "Payroll" },
  bancos: { es: "Bancos", en: "Banks" },
  cajas: { es: "Cajas y arqueos", en: "Cash boxes and counts" },
  recibos: { es: "Recibos", en: "Receipts" },
  proveedores: { es: "Facturas y pagos a proveedores", en: "Supplier invoices and payments" },
  donaciones: { es: "Donaciones", en: "Donations" },
  fondos: { es: "Fondos", en: "Funds" },
  cierre: { es: "Cierres contables", en: "Accounting closings" },
  inventario: { es: "Inventario", en: "Inventory" },
  activos_fijos: { es: "Activos fijos", en: "Fixed assets" },
  calculadoras: { es: "Calculadoras", en: "Calculators" },
};

export const CODIGOS_TRANSACCION: readonly DefinicionCodigo[] = [
  ...CODIGOS_TESORERIA,
  ...CODIGOS_PROVEEDORES,
  ...CODIGOS_PATRIMONIO,
  ...CODIGOS_OPERACIONES,
  // ── Nómina: gasto de sueldos por programa (centro de costo) ──
  {
    codigo: "NOM_SUELDO_HABITUDES",
    modulo: "nomina",
    proceso: "sueldo_habitudes",
    nombre: { es: "Sueldos del programa Habitudes", en: "Habitudes program salaries" },
    ayuda: { es: "Sueldo devengado del personal del programa Habitudes.", en: "Salary earned by Habitudes program staff." },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_SUELDO_ALOJAMIENTO",
    modulo: "nomina",
    proceso: "sueldo_alojamiento",
    nombre: { es: "Sueldos de alojamiento y comedor", en: "Housing and dining salaries" },
    ayuda: { es: "Sueldo devengado del personal de alojamiento y comedor.", en: "Salary earned by housing and dining staff." },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_SUELDO_FORMACION_360",
    modulo: "nomina",
    proceso: "sueldo_formacion_360",
    nombre: { es: "Sueldos de Formación 360", en: "Formation 360 salaries" },
    ayuda: { es: "Sueldo devengado del personal de Global Effect 360.", en: "Salary earned by Global Effect 360 staff." },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_SUELDO_BECAS",
    modulo: "nomina",
    proceso: "sueldo_becas",
    nombre: { es: "Sueldos del programa de becas", en: "Scholarship program salaries" },
    ayuda: { es: "Sueldo devengado del personal del programa de becas.", en: "Salary earned by scholarship program staff." },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_SUELDO_ADMINISTRATIVO",
    modulo: "nomina",
    proceso: "sueldo_administrativo",
    nombre: { es: "Sueldos administrativos e institucionales", en: "Administrative and institutional salaries" },
    ayuda: {
      es: "Sueldo del personal administrativo, institucional y de cualquier programa sin cuenta propia.",
      en: "Salary of administrative and institutional staff and of any program without its own account.",
    },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_SUELDO_JUAN_BOSCH",
    modulo: "nomina",
    proceso: "sueldo_juan_bosch",
    nombre: { es: "Sueldos del programa Juan Bosch", en: "Juan Bosch program salaries" },
    ayuda: { es: "Sueldo devengado del personal del programa Juan Bosch.", en: "Salary earned by Juan Bosch program staff." },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_VACACIONES_GASTO",
    modulo: "nomina",
    proceso: "vacaciones_gasto",
    nombre: { es: "Gasto de vacaciones", en: "Vacation expense" },
    ayuda: {
      es: "Pago anticipado de vacaciones al personal antes del cierre de la nómina mensual.",
      en: "Advance vacation pay recorded before the monthly payroll run.",
    },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_PUENTE_TSS_PATRONAL",
    modulo: "nomina",
    proceso: "puente_tss_patronal",
    nombre: { es: "CxC Puente TSS Patronal", en: "Employer TSS Bridge Receivable" },
    ayuda: {
      es: "Cuenta puente temporal para el aporte patronal TSS adelantado en vacaciones; se reversa automáticamente al aplicar la nómina del período.",
      en: "Temporary bridge account for employer TSS contribution recorded on advance vacation pay; automatically reversed when the monthly payroll runs.",
    },
    naturaleza: "debito",
  },
  // ── Nómina: aportes patronales como gasto ──
  {
    codigo: "NOM_TSS_GASTO",
    modulo: "nomina",
    proceso: "tss_gasto",
    nombre: { es: "Gasto de TSS (empleador)", en: "TSS employer expense" },
    ayuda: {
      es: "Aporte patronal consolidado a la TSS (AFP, SFS y Riesgo Laboral) como gasto de la Fundación.",
      en: "Consolidated employer TSS contribution (AFP, SFS and Occupational Risk) as an expense.",
    },
    naturaleza: "debito",
  },
  {
    codigo: "NOM_INFOTEP_EMPLEADOR_GASTO",
    modulo: "nomina",
    proceso: "infotep_empleador_gasto",
    nombre: { es: "INFOTEP empleador (gasto)", en: "Employer INFOTEP (expense)" },
    ayuda: { es: "Aporte patronal a INFOTEP, como gasto.", en: "Employer INFOTEP contribution, as an expense." },
    naturaleza: "debito",
  },
  // ── Nómina: lo que queda por pagar a la TSS, INFOTEP y DGII ──
  {
    codigo: "NOM_TSS_X_PAGAR",
    modulo: "nomina",
    proceso: "tss_por_pagar",
    nombre: { es: "TSS por pagar", en: "TSS payable" },
    ayuda: {
      es: "Retenciones de empleados (AFP y SFS) y aportes patronales (AFP, SFS y Riesgo Laboral) por pagar a la TSS.",
      en: "Employee withholdings (AFP, SFS) and employer contributions (AFP, SFS, Occupational Risk) owed to TSS.",
    },
    naturaleza: "credito",
  },
  {
    codigo: "NOM_INFOTEP_EMPLEADOR_X_PAGAR",
    modulo: "nomina",
    proceso: "infotep_empleador",
    nombre: { es: "INFOTEP empleador por pagar", en: "Employer INFOTEP payable" },
    ayuda: { es: "Aporte patronal a INFOTEP pendiente de pago.", en: "Employer INFOTEP contribution owed." },
    naturaleza: "credito",
  },
  {
    codigo: "NOM_ISR_X_PAGAR",
    modulo: "nomina",
    proceso: "isr_empleado",
    nombre: { es: "ISR por pagar", en: "Income tax (ISR) payable" },
    ayuda: { es: "ISR retenido a los empleados que se debe pagar a la DGII.", en: "Income tax (ISR) withheld from employees, owed to the DGII." },
    naturaleza: "credito",
  },
];

/** `true` si el texto tiene la forma de un código (lo usan las acciones y la prueba). */
export const FORMATO_CODIGO = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

const POR_CODIGO = new Map(CODIGOS_TRANSACCION.map((d) => [d.codigo, d]));

export function definicionDe(codigo: string): DefinicionCodigo | undefined {
  return POR_CODIGO.get(codigo);
}

export function codigosDeModulo(modulo: ModuloCodigo): DefinicionCodigo[] {
  return CODIGOS_TRANSACCION.filter((d) => d.modulo === modulo);
}

/** Módulos en el orden en que se muestran (el de `ETIQUETA_MODULO`). */
export function modulosConCodigos(): ModuloCodigo[] {
  return (Object.keys(ETIQUETA_MODULO) as ModuloCodigo[]).filter((m) => codigosDeModulo(m).length > 0);
}

/** El idioma de la interfaz; cualquier otro cae en español. */
export function textoEn(texto: TextoBilingue, locale: string): string {
  return locale === "en" ? texto.en : texto.es;
}
