import {
  BarChart3,
  BookOpen,
  Boxes,
  Bus,
  Calculator,
  Coins,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Fuel,
  HandCoins,
  HandHeart,
  History,
  Inbox,
  Landmark,
  GraduationCap,
  Layers,
  NotebookPen,
  PieChart,
  ScrollText,
  Settings,
  ShoppingBag,
  Sun,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";

import type { Permiso } from "@/lib/rbac";

/**
 * Los módulos del Departamento de Contabilidad, en un solo sitio.
 *
 * De esta lista salen tres cosas que antes se escribían por separado y se
 * desalineaban: el menú lateral del rol `contabilidad` (agrupado), el área de
 * Finanzas del menú de administración y el lanzador de la pantalla de inicio.
 * Añadir un módulo nuevo —nómina, presupuestos, contabilidad general— es añadir
 * su entrada aquí y su ruta; el menú, el inicio y el buscador lo recogen solos.
 *
 * Algunas herramientas viven fuera de `/contabilidad` porque las usan también
 * otros roles (las rendiciones las envía cualquier colaborador; el inventario de
 * activos lo audita administración). No se mueven: se listan aquí para que el
 * contable las encuentre en su departamento sin saber dónde están.
 *
 * `etiqueta` es una clave del espacio `nav`; `descripcion`, una de
 * `contab.modulos`.
 *
 * Fuera de la lista (Observaciones #1, nov 2026): consumibles, calculadoras, centros de costo, comprobantes
 * recibidos, fondos y la rendición por fondo; y `/reportes`, que repetía los estados financieros. Sus rutas y tablas
 * siguen en pie a propósito: volver a mostrar uno es devolver su entrada. Impuestos, retenciones, activos fijos,
 * órdenes de compra, terceros y donaciones volvieron el 23 dic 2026 por decisión del usuario.
 */

export const GRUPOS_CONTABLES = [
  "general",
  "tesoreria",
  "ingresos",
  "gastos",
  "activos",
  "departamento",
] as const;

export type GrupoContable = (typeof GRUPOS_CONTABLES)[number];

export type ModuloContable = {
  /** Identificador estable: clave de React y de traducción. */
  clave: string;
  grupo: GrupoContable;
  /** Clave dentro del espacio `nav`. */
  etiqueta: string;
  href: string;
  icono: React.ComponentType<{ className?: string }>;
  /** Sin permiso (ni `universal`), el módulo no aparece ni en el menú ni en el inicio. */
  permiso?: Permiso;
  /** Pantalla abierta a todo el personal, sin permiso que la proteja. */
  universal?: boolean;
  /**
   * Si va también en el área de Finanzas del menú de administración.
   *
   * Las herramientas compartidas (rendiciones, inventario, solicitudes) ya
   * tienen su entrada propia en ese menú: repetirlas daría dos enlaces iguales.
   */
  enAdministracion: boolean;
};

export const MODULOS_CONTABLES: readonly ModuloContable[] = [
  // ── Mi día: la cola de decisiones de hoy, antes que los libros ──────
  {
    clave: "mi-dia",
    grupo: "general",
    etiqueta: "accountingMyDay",
    href: "/contabilidad/mi-dia",
    icono: Sun,
    permiso: "contabilidad.leer",
    enAdministracion: false,
  },
  // ── Contabilidad general: los libros que salen de todo lo demás ─────
  {
    clave: "asientos",
    grupo: "general",
    etiqueta: "journalEntries",
    href: "/contabilidad/asientos",
    icono: NotebookPen,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "libros",
    grupo: "general",
    etiqueta: "ledgers",
    href: "/contabilidad/libros",
    icono: BookOpen,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "presupuesto",
    grupo: "general",
    etiqueta: "budget",
    href: "/contabilidad/presupuesto",
    icono: PieChart,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "reportes-financieros",
    grupo: "general",
    etiqueta: "financialStatements",
    href: "/contabilidad/estados-financieros",
    icono: BarChart3,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "costo-estudiantes",
    grupo: "general",
    etiqueta: "studentCost",
    href: "/reportes/costo-por-estudiante",
    icono: GraduationCap,
    permiso: "expedientes.costos.leer",
    enAdministracion: true,
  },
  {
    clave: "cierre-contable",
    grupo: "general",
    etiqueta: "accountingClosing",
    href: "/contabilidad/cierre",
    icono: FileCheck2,
    permiso: "contabilidad.cerrar_periodo",
    enAdministracion: true,
  },
  {
    clave: "impuestos",
    grupo: "general",
    etiqueta: "taxes",
    href: "/contabilidad/impuestos",
    icono: FileSpreadsheet,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "actividad",
    grupo: "general",
    etiqueta: "accountingActivity",
    href: "/contabilidad/registro-de-actividad",
    icono: ScrollText,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  // ── Tesorería: dónde está el dinero ─────────────────────────────────
  {
    clave: "bancos",
    grupo: "tesoreria",
    etiqueta: "banks",
    href: "/contabilidad/bancos",
    icono: Landmark,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "cajas",
    grupo: "tesoreria",
    etiqueta: "boxes",
    href: "/contabilidad/cajas",
    icono: Wallet,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  // ── Ingresos ────────────────────────────────────────────────────────
  {
    clave: "donaciones",
    grupo: "ingresos",
    etiqueta: "donations",
    href: "/contabilidad/donaciones",
    icono: HandHeart,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  // ── Gastos ──────────────────────────────────────────────────────────
  {
    clave: "proveedores",
    grupo: "gastos",
    etiqueta: "suppliers",
    href: "/contabilidad/proveedores",
    icono: Users,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "cxp",
    grupo: "gastos",
    etiqueta: "payables",
    href: "/contabilidad/cuentas-por-pagar",
    icono: HandCoins,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "solicitudes_cxp",
    grupo: "gastos",
    etiqueta: "requests",
    href: "/contabilidad/cuentas-por-pagar/solicitudes",
    icono: ScrollText,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "ordenes-compra",
    grupo: "gastos",
    etiqueta: "purchaseOrders",
    href: "/contabilidad/ordenes-compra",
    icono: ShoppingBag,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "retenciones",
    grupo: "gastos",
    etiqueta: "withholdingCertificates",
    href: "/contabilidad/retenciones",
    icono: FileText,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "terceros",
    grupo: "gastos",
    etiqueta: "thirdParties",
    href: "/contabilidad/terceros",
    icono: UserCheck,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "pasaje",
    grupo: "gastos",
    etiqueta: "pasaje",
    href: "/contabilidad/pasaje",
    icono: Bus,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "combustible",
    grupo: "gastos",
    etiqueta: "fuel",
    href: "/contabilidad/combustible",
    icono: Fuel,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "nomina",
    grupo: "gastos",
    etiqueta: "payroll",
    href: "/contabilidad/nomina",
    icono: Users,
    permiso: "contabilidad.nomina",
    enAdministracion: true,
  },
  {
    clave: "nomina-formularios",
    grupo: "gastos",
    etiqueta: "payrollForms",
    href: "/contabilidad/nomina/formularios",
    icono: FileText,
    permiso: "contabilidad.nomina",
    enAdministracion: false,
  },
  {
    clave: "nomina-historico",
    grupo: "gastos",
    etiqueta: "payrollHistory",
    href: "/contabilidad/nomina/historico",
    icono: History,
    permiso: "contabilidad.nomina",
    enAdministracion: false,
  },
  {
    clave: "nomina-configuracion",
    grupo: "gastos",
    etiqueta: "payrollSettings",
    href: "/contabilidad/nomina/configuracion",
    icono: Settings,
    permiso: "contabilidad.nomina",
    enAdministracion: false,
  },
  // ── Activos y Kardex ────────────────────────────────────────────────
  {
    clave: "activos-fijos",
    grupo: "activos",
    etiqueta: "fixedAssets",
    href: "/contabilidad/activos-fijos",
    icono: Layers,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
  {
    clave: "inventario",
    grupo: "activos",
    etiqueta: "inventory",
    href: "/operaciones/inventario",
    icono: Boxes,
    permiso: "inventario.leer",
    enAdministracion: false,
  },
  // ── Trabajo del departamento ────────────────────────────────────────
  {
    clave: "solicitudes",
    grupo: "departamento",
    etiqueta: "requests",
    href: "/solicitudes",
    icono: Inbox,
    // Cualquiera con sesión puede pedir algo; lo que resuelve cada quien lo
    // decide la pantalla.
    universal: true,
    enAdministracion: false,
  },
  {
    clave: "equipo",
    grupo: "departamento",
    etiqueta: "accountingTeam",
    href: "/contabilidad/equipo",
    icono: Users,
    permiso: "contabilidad.configurar",
    enAdministracion: false,
  },
  {
    clave: "configuracion",
    grupo: "departamento",
    etiqueta: "accountingSettings",
    href: "/contabilidad/configuracion",
    icono: Settings,
    permiso: "contabilidad.leer",
    enAdministracion: true,
  },
];

/** Los módulos de un grupo, en el orden declarado. */
export function modulosDeGrupo(grupo: GrupoContable): ModuloContable[] {
  return MODULOS_CONTABLES.filter((modulo) => modulo.grupo === grupo);
}
