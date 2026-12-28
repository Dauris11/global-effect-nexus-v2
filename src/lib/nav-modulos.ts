import {
  Banknote,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Calculator,
  CalendarDays,
  CalendarRange,
  Camera,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Coins,
  FileSpreadsheet,
  FileText,
  FileWarning,
  FolderKanban,
  Gauge,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  History,
  Home,
  KeyRound,
  Landmark,
  Fuel,
  Layers,
  Library,
  Lock,
  Mail,
  Map,
  Megaphone,
  Package,
  PieChart,
  School,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Table2,
  Timer,
  Truck,
  UserCog,
  UserPlus,
  UserX,
  Users,
  Utensils,
  Video,
  Wallet,
  Wrench,
  type LucideIcon,
} from "@/components/ui/icon";

import type { Permiso, Rol } from "@/lib/rbac";

/**
 * Sidebar por rol de ≤ 9 enlaces (docs/ux-rules.md §13): cada enlace es un MÓDULO y lo que antes eran
 * entradas sueltas pasa a ser sus PESTAÑAS, dentro de la pantalla. Las pestañas son las rutas de siempre
 * (subrutas, no `?tab=`), así que ningún enlace guardado se rompe; el módulo no tiene ruta propia: su enlace
 * lleva a la primera pestaña que la persona puede abrir.
 *
 * Este archivo es solo configuración y lógica pura (lo comparten el servidor y el cliente). El permiso de
 * cada pestaña NO se repite aquí: se toma de la entrada del menú completo de `nav.ts` con el mismo `href`
 * (la que protege la pantalla), para que menú y pantalla nunca se contradigan.
 */

export type PestanaNav = {
  /** Clave dentro de `nav.tab`. */
  etiqueta: string;
  href: string;
  /** Rutas hijas que también cuentan como esta pestaña (detalles). */
  activoEn?: readonly string[];
  /** Solo cuenta la ruta idéntica, no las hijas: la raíz de un módulo (`/contabilidad`) no debe adueñarse de pantallas sueltas que cuelgan de ella. */
  soloExacta?: boolean;
  /**
   * Pantallas de primer nivel que viven DENTRO de esta pestaña (Prematrícula y Materias dentro de Global Effect
   * 360): con ellas abiertas la pestaña sigue activa y las pestañas del módulo se siguen viendo.
   */
  subrutas?: readonly string[];
  /**
   * Pestañas consecutivas con el mismo grupo se pintan como UNA pestaña (`nav.tabGroup.<grupo>`) y, con ella
   * activa, una fila secundaria con sus pantallas. Para módulos con demasiadas pestañas (Contabilidad tenía 14).
   */
  grupo?: string;
};

export type ModuloNav = {
  id: string;
  /** Clave dentro de `nav.m`: es el texto del enlace del sidebar. */
  etiqueta: string;
  icono: React.ComponentType<{ className?: string }>;
  pestanas: readonly PestanaNav[];
  /** Distintivo numérico: vencidos de Inicio o solicitudes que me tocan. */
  insignia?: "vencidos" | "solicitudes";
  /** Va abajo, separado y en gris (Calendario, Reuniones, Reportes, Configuración). */
  pie?: boolean;
};

const p = (etiqueta: string, href: string, activoEn?: readonly string[], soloExacta?: boolean): PestanaNav => ({ etiqueta, href, activoEn, soloExacta });
const enGrupo = (grupo: string, ...pestanas: PestanaNav[]): PestanaNav[] => pestanas.map((x) => ({ ...x, grupo }));

export const MODULOS: Record<string, ModuloNav> = {
  inicio: { id: "inicio", etiqueta: "home", icono: Home, pestanas: [p("home", "/inicio")], insignia: "vencidos" },
  estudiantes: {
    id: "estudiantes",
    etiqueta: "students",
    icono: Users,
    pestanas: [p("files", "/estudiantes/expedientes"), p("paperRecords", "/estudiantes/expedientes/papel"), p("groupSignup", "/estudiantes/expedientes/registro"), p("atRisk", "/estudiantes/en-riesgo"), p("sanctions", "/estudiantes/sanciones"), p("scholarships", "/estudiantes/becas")],
  },
  academico: {
    id: "academico",
    etiqueta: "academic",
    icono: GraduationCap,
    pestanas: [
      p("universities", "/academico/universidades"),
      p("grades", "/academico/calificaciones"),
      p("terms", "/academico/periodos"),
      // Prematrícula y Materias son de Global Effect 360 (pedido de la Fundación): van dentro, con su subnavegación.
      { ...p("g360", "/academico/global-effect-360"), subrutas: ["/academico/global-effect-360/prematricula", "/academico/global-effect-360/materias"] },
    ],
  },
  patrocinadores: {
    id: "patrocinadores",
    etiqueta: "sponsors",
    icono: HandCoins,
    pestanas: [p("list", "/patrocinadores/lista"), p("letters", "/patrocinadores/cartas"), p("toDecide", "/patrocinadores/por-decidir")],
  },
  solicitudes: { id: "solicitudes", etiqueta: "requests", icono: ClipboardList, pestanas: [p("requests", "/solicitudes")], insignia: "solicitudes" },
  proyectos: {
    id: "proyectos",
    etiqueta: "projects",
    icono: FolderKanban,
    pestanas: [p("board", "/proyectos/tablero"), p("timeline", "/proyectos/linea-de-tiempo"), p("myTasks", "/proyectos/mis-tareas")],
  },
  operaciones: {
    id: "operaciones",
    etiqueta: "operations",
    icono: Briefcase,
    pestanas: [
      p("inventory", "/operaciones/inventario"),
      p("monthlyServices", "/operaciones/servicios-mensuales"),
      p("meals", "/operaciones/comida"),
      p("transport", "/operaciones/transporte"),
    ],
  },
  habitudes: {
    id: "habitudes",
    etiqueta: "habitudes",
    icono: BookOpen,
    // Quien no tenga el permiso de una pestaña no la ve: Administración ve Profesores y Materiales.
    pestanas: [
      p("programTeachers", "/habitudes/profesores"),
      p("prequalification", "/habitudes/visitas/precalificacion"),
      p("recruitment", "/habitudes/visitas/reclutamiento"),
      p("schoolsTab", "/habitudes/liceos"),
      p("teachersToday", "/habitudes/hoy"),
      p("materials", "/habitudes/materiales"),
    ],
  },
  // Solo dirección: todas las pantallas de contabilidad como pestañas (los demás roles de contabilidad usan sus módulos).
  contabilidad: {
    id: "contabilidad",
    etiqueta: "accounting",
    icono: Landmark,
    pestanas: [
      // El módulo abre en su inicio (prioridades + 3 cifras).
      p("home", "/contabilidad", undefined, true),
      // 14 pestañas desbordaban la pantalla (revisión de UX, dic 2026): cuatro grupos con su fila secundaria.
      ...enGrupo("daily", p("journal", "/contabilidad/asientos"), p("banks", "/contabilidad/bancos"), p("cashboxes", "/contabilidad/cajas"), p("donations", "/contabilidad/donaciones")),
      ...enGrupo(
        "payments",
        p("suppliers", "/contabilidad/proveedores"),
        p("payables", "/contabilidad/cuentas-por-pagar"),
        p("requests", "/contabilidad/cuentas-por-pagar/solicitudes"),
        p("purchaseOrders", "/contabilidad/ordenes-compra"),
        p("thirdParties", "/contabilidad/terceros"),
        p("pasaje", "/contabilidad/pasaje"),
        p("fuel", "/contabilidad/combustible"),
        p("payroll", "/contabilidad/nomina"),
      ),
      ...enGrupo(
        "reports",
        p("budget", "/contabilidad/presupuesto"),
        p("financialStatements", "/contabilidad/estados-financieros"),
        p("ledgers", "/contabilidad/libros"),
      ),
      ...enGrupo("taxes", p("taxes", "/contabilidad/impuestos"), p("withholdings", "/contabilidad/retenciones"), p("fixedAssets", "/contabilidad/activos-fijos")),
      ...enGrupo("closing", p("closing", "/contabilidad/cierre"), p("activityLog", "/contabilidad/registro-de-actividad")),
    ],
  },
  calendario: { id: "calendario", etiqueta: "calendar", icono: CalendarDays, pie: true, pestanas: [p("calendar", "/calendario")] },
  // Módulo propio y no pestaña de Calendario: ahí el personal no las encontraba (dic 2026).
  reuniones: { id: "reuniones", etiqueta: "meetings", icono: Video, pie: true, pestanas: [p("meetings", "/calendario/reuniones"), p("monthlyMeeting", "/calendario/reunion-mensual")] },
  // El mismo módulo, en la lista principal (docente y Habitudes lo usan a diario; abajo y en gris es para el personal).
  calendarioPrincipal: { id: "calendarioPrincipal", etiqueta: "calendar", icono: CalendarDays, pestanas: [p("calendar", "/calendario"), p("meetings", "/calendario/reuniones"), p("monthlyMeeting", "/calendario/reunion-mensual")] },
  reportes: { id: "reportes", etiqueta: "reports", icono: BarChart3, pie: true, // Una sola pestaña (no se pinta): las secciones van en el menú interno de Reportes (ronda 4, `src/lib/reportes.ts`).
    pestanas: [p("reports", "/reportes")] },
  configuracion: {
    id: "configuracion",
    etiqueta: "settings",
    icono: Settings,
    pie: true,
    pestanas: [
      p("general", "/configuracion"),
      p("staff", "/configuracion/usuarios"),
      p("permissions", "/configuracion/permisos"),
      p("announcements", "/configuracion/anuncios"),
      p("ia", "/configuracion/ia"),
      p("accountingSettings", "/configuracion/contabilidad"),
      // Solo para `tecnico.dev_panel`: la pestaña se filtra por el permiso que declara `nav.ts` (regla 17).
      p("devTools", "/configuracion/herramientas-tecnicas"),
    ],
  },

  // ── contabilidad (rol) ─────────────────────────────────────────
  asientos: { id: "asientos", etiqueta: "journalEntries", icono: ScrollText, pestanas: [p("journal", "/contabilidad/asientos")] },
  bancosCajas: { id: "bancosCajas", etiqueta: "banksCash", icono: Wallet, pestanas: [p("banks", "/contabilidad/bancos"), p("cashboxes", "/contabilidad/cajas"), p("donations", "/contabilidad/donaciones")] },
  porPagar: {
    id: "porPagar",
    etiqueta: "payables",
    icono: HandCoins,
    pestanas: [
      p("suppliers", "/contabilidad/proveedores"),
      p("payables", "/contabilidad/cuentas-por-pagar"),
      p("requests", "/contabilidad/cuentas-por-pagar/solicitudes"),
      p("purchaseOrders", "/contabilidad/ordenes-compra"),
      p("withholdings", "/contabilidad/retenciones"),
      p("thirdParties", "/contabilidad/terceros"),
    ],
  },
  pasaje: {
    id: "pasaje",
    etiqueta: "pasaje",
    icono: Bus,
    pestanas: [p("pasaje", "/contabilidad/pasaje"), p("fuel", "/contabilidad/combustible")],
  },
  nomina: {
    id: "nomina",
    etiqueta: "payroll",
    icono: Users,
    pestanas: [
      p("payroll", "/contabilidad/nomina", undefined, true),
      p("payrollForms", "/contabilidad/nomina/formularios"),
      p("payrollHistory", "/contabilidad/nomina/historico"),
      p("payrollSettings", "/contabilidad/nomina/configuracion"),
    ],
  },
  presupuesto: { id: "presupuesto", etiqueta: "budget", icono: Calculator, pestanas: [p("budget", "/contabilidad/presupuesto")] },
  reportesConta: {
    id: "reportesConta",
    etiqueta: "reports",
    icono: BarChart3,
    pestanas: [
      p("financialStatements", "/contabilidad/estados-financieros"),
      p("studentCost", "/reportes/costo-por-estudiante"),
      p("ledgers", "/contabilidad/libros"),
      p("activityLog", "/contabilidad/registro-de-actividad"),
    ],
  },
  cierre: { id: "cierre", etiqueta: "closing", icono: Lock, pestanas: [p("closing", "/contabilidad/cierre"), p("taxes", "/contabilidad/impuestos"), p("fixedAssets", "/contabilidad/activos-fijos")] },
  configConta: { id: "configConta", etiqueta: "accountingSettings", icono: Settings, pestanas: [p("accountingSettings", "/contabilidad/configuracion"), p("accountingTeam", "/contabilidad/equipo")] },

  // ── docente ────────────────────────────────────────────────────
  misClasesDocente: { id: "misClasesDocente", etiqueta: "myClasses", icono: BookOpen, pestanas: [p("myClasses", "/portal/profesor/clases")] },
  porCalificar: { id: "porCalificar", etiqueta: "toGrade", icono: ClipboardCheck, pestanas: [p("toGrade", "/portal/profesor/por-calificar")] },

  // ── estudiante ─────────────────────────────────────────────────
  misClases: {
    id: "misClases",
    etiqueta: "myClasses",
    icono: BookOpen,
    pestanas: [p("classes", "/portal/estudiante/clases"), p("tasks", "/portal/estudiante/tareas"), p("prematricula", "/portal/estudiante/prematricula")],
  },
  calificaciones: { id: "calificaciones", etiqueta: "grades", icono: Star, pestanas: [p("grades", "/portal/estudiante/calificaciones")] },
  // «Mi beca» ya no existe: no le mostraba nada que pudiera hacer. Comida y transporte van separados (regla 16).
  comidaEst: { id: "comidaEst", etiqueta: "meals", icono: Utensils, pestanas: [p("meals", "/portal/estudiante/comida")] },
  transporteEst: { id: "transporteEst", etiqueta: "transport", icono: Bus, pestanas: [p("transport", "/portal/estudiante/transporte")] },
  servicioMensual: {
    id: "servicioMensual",
    etiqueta: "monthlyService",
    icono: HeartHandshake,
    pestanas: [p("monthlyService", "/portal/estudiante/servicio-mensual"), p("sanctions", "/portal/estudiante/sanciones")],
  },
  solicitudesEst: { id: "solicitudesEst", etiqueta: "requests", icono: ClipboardList, pestanas: [p("requests", "/portal/estudiante/solicitudes")] },
  calendarioEst: { id: "calendarioEst", etiqueta: "calendar", icono: CalendarDays, pestanas: [p("calendar", "/portal/estudiante/calendario"), p("meetings", "/calendario/reuniones")] },

  // ── habitudes ──────────────────────────────────────────────────
  // El reclutamiento nace de la visita (pedido de la Fundación, dic 2026): es una pestaña de Visitas,
  // no un módulo aparte. La ficha, el formulario guiado y la edición son detalles bajo esa pestaña.
  visitas: {
    id: "visitas",
    etiqueta: "visits",
    icono: Camera,
    pestanas: [p("logVisit", "/habitudes/visitas/registrar"), p("prequalification", "/habitudes/visitas/precalificacion"), p("recruitment", "/habitudes/visitas/reclutamiento")],
  },
  recursos: { id: "recursos", etiqueta: "materials", icono: Library, pestanas: [p("materials", "/habitudes/materiales")] },
  evidencias: { id: "evidencias", etiqueta: "evidences", icono: FileText, pestanas: [p("evidences", "/habitudes/evidencias")] },
  liceos: {
    id: "liceos",
    etiqueta: "schools",
    icono: School,
    pestanas: [p("schoolsTab", "/habitudes/liceos"), p("programTeachers", "/habitudes/profesores"), p("teachersToday", "/habitudes/hoy"), p("impact", "/habitudes/reportes")],
  },

  // Quien lleva las cartas sin llevar a los patrocinadores (permisos `cartas.*` a título personal, 0251).
  cartas: { id: "cartas", etiqueta: "sponsorLetters", icono: Mail, pestanas: [p("letters", "/patrocinadores/cartas")] },

  // ── chofer ─────────────────────────────────────────────────────
  viajeDeHoy: { id: "viajeDeHoy", etiqueta: "tripToday", icono: Bus, pestanas: [p("tripToday", "/portal/chofer")] },
};

/** Los módulos del sidebar de cada rol, en orden. Máximo 9 sin contar los de `pie`. */
export const SIDEBAR_POR_ROL: Record<Rol, readonly string[]> = {
  owner: ["inicio", "estudiantes", "academico", "patrocinadores", "solicitudes", "proyectos", "operaciones", "habitudes", "contabilidad", "calendario", "reuniones", "reportes", "configuracion"],
  developer: ["inicio", "estudiantes", "academico", "patrocinadores", "solicitudes", "proyectos", "operaciones", "habitudes", "contabilidad", "calendario", "reuniones", "reportes", "configuracion"],
  admin: ["inicio", "estudiantes", "academico", "patrocinadores", "solicitudes", "proyectos", "operaciones", "habitudes", "calendario", "reuniones", "reportes", "configuracion"],
  contabilidad: ["inicio", "asientos", "bancosCajas", "porPagar", "pasaje", "nomina", "presupuesto", "reportesConta", "cierre", "configConta", "reuniones"],
  docente: ["inicio", "misClasesDocente", "porCalificar", "calendarioPrincipal", "solicitudes"],
  estudiante: ["inicio", "misClases", "calificaciones", "comidaEst", "transporteEst", "servicioMensual", "solicitudesEst", "calendarioEst"],
  habitudes: ["inicio", "visitas", "recursos", "evidencias", "solicitudes", "calendarioPrincipal"],
  dir_habitudes: ["inicio", "visitas", "recursos", "evidencias", "liceos", "solicitudes", "calendarioPrincipal"],
  // «Inicio» también para el chofer: `/inicio` es la entrada única de todos los roles.
  chofer: ["inicio", "viajeDeHoy", "reuniones"],
};

/** Lo que `nav.ts` sabe de cada pantalla: qué permiso la protege (se busca por `href`). */
export type AccesoDeHref = { permiso?: Permiso; algunPermiso?: readonly Permiso[]; universal?: boolean } | undefined;

/**
 * `ocultas`: rutas que hoy no aplican aunque haya permiso (p. ej. la prematrícula del estudiante fuera de
 * su ventana). Las decide el servidor en el layout; no es control de acceso, solo evita ofrecer lo que está vacío.
 */
type Contexto = { acceso: (href: string) => AccesoDeHref; puede: (permiso: Permiso) => boolean; ocultas?: ReadonlySet<string> };

function pestanaVisible(pest: PestanaNav, { acceso, puede, ocultas }: Contexto): boolean {
  if (ocultas?.has(pest.href)) return false;
  const a = acceso(pest.href);
  if (!a) return false;
  if (a.universal) return true;
  if (a.permiso) return puede(a.permiso);
  if (a.algunPermiso) return a.algunPermiso.some(puede);

  return false;
}

export type ModuloVisible = ModuloNav & { href: string; pestanasVisibles: PestanaNav[] };

/** Los módulos del rol que la persona puede abrir, con su enlace (la primera pestaña permitida). */
export function modulosVisibles(rol: Rol, ctx: Contexto): ModuloVisible[] {
  const propios = SIDEBAR_POR_ROL[rol];
  // Dar clases de 360 sin ser docente es un permiso personal: sin esto la pantalla solo se hallaba con el buscador.
  // Quien coordina lo académico ya las tiene dentro de su módulo.
  const docencia = ctx.puede("docencia.impartir") && !propios.includes("academico") ? ["misClasesDocente", "porCalificar"].filter((id) => !propios.includes(id)) : [];

  // Igual con las otras funciones que se dan a una persona: ser profesor de Habitudes y llevar las cartas.
  const visitas = ctx.puede("habitudes.evidencias.subir") && !propios.includes("habitudes") ? ["visitas", "recursos", "evidencias"].filter((id) => !propios.includes(id)) : [];
  const cartas = ctx.puede("cartas.leer") && !propios.includes("patrocinadores") ? ["cartas"] : [];

  return [...propios, ...docencia, ...visitas, ...cartas].flatMap((id) => {
    const m = MODULOS[id];
    const visibles = m.pestanas.filter((pest) => pestanaVisible(pest, ctx));

    return visibles.length > 0 ? [{ ...m, href: visibles[0].href, pestanasVisibles: visibles }] : [];
  });
}

const casa = (ruta: string, href: string) => ruta === href || ruta.startsWith(`${href}/`);

/** La pestaña (y su módulo) más específica que casa con la ruta, entre los módulos visibles del rol. */
export function pestanaActiva(rol: Rol, ruta: string, ctx: Contexto): { modulo: ModuloVisible; pestana: PestanaNav; exacta: boolean } | null {
  let mejor: { modulo: ModuloVisible; pestana: PestanaNav; exacta: boolean; largo: number } | null = null;

  for (const modulo of modulosVisibles(rol, ctx)) {
    for (const pestana of modulo.pestanasVisibles) {
      for (const prefijo of [pestana.href, ...(pestana.activoEn ?? [])]) {
        const coincide = pestana.soloExacta && prefijo === pestana.href ? ruta === prefijo : casa(ruta, prefijo);
        if (coincide && (!mejor || prefijo.length > mejor.largo)) {
          mejor = { modulo, pestana, exacta: ruta === pestana.href || (pestana.subrutas ?? []).includes(ruta), largo: prefijo.length };
        }
      }
    }
  }

  return mejor;
}

/**
 * Un icono por pestaña (clave de `nav.tab`), del mismo tamaño que su nombre (`size-[1.15em]` en `TabsTrigger`).
 * Una pestaña sin entrada aquí usa `ICONO_PESTANA_POR_DEFECTO`.
 */
export const ICONO_DE_PESTANA: Record<string, LucideIcon> = {
  home: Home,
  files: Users,
  atRisk: UserX,
  sanctions: FileWarning,
  scholarships: HeartHandshake,
  universities: Building2,
  grades: Star,
  terms: CalendarRange,
  prematricula: ClipboardCheck,
  subjects: Library,
  g360: Sparkles,
  list: Table2,
  letters: Mail,
  requests: ClipboardList,
  board: FolderKanban,
  timeline: Timer,
  myTasks: CheckCircle2,
  inventory: Package,
  monthlyServices: HeartHandshake,
  monthlyService: HeartHandshake,
  meals: Utensils,
  transport: Bus,
  activityLog: History,
  programs: GraduationCap,
  materials: Layers,
  fuel: Fuel,
  hub: BookOpen,
  journal: ScrollText,
  banks: Landmark,
  cashboxes: Wallet,
  suppliers: Truck,
  payables: HandCoins,
  pasaje: Bus,
  payroll: Users,
  payrollSettings: Settings,
  budget: PieChart,
  financialStatements: FileSpreadsheet,
  ledgers: BookOpen,
  closing: Lock,
  calendar: CalendarDays,
  meetings: Video,
  reports: BarChart3,
  studentCost: CircleDollarSign,
  general: Settings,
  staff: UserCog,
  permissions: KeyRound,
  announcements: Megaphone,
  accountingSettings: Wrench,
  expenseReports: Banknote,
  myClasses: BookOpen,
  toGrade: ClipboardCheck,
  classes: BookOpen,
  tasks: CheckCircle2,
  scholarshipTab: HeartHandshake,
  logVisit: Camera,
  recruitment: UserPlus,
  evidences: FileText,
  schoolsTab: School,
  team: Users,
  impact: BarChart3,
  tripToday: Bus,
  expenses: Wallet,
  taxes: Calculator,
  withholdings: FileText,
  fixedAssets: Building2,
  purchaseOrders: ClipboardList,
  thirdParties: Users,
  donations: HeartHandshake,
};
export const ICONO_PESTANA_POR_DEFECTO: LucideIcon = Layers;
