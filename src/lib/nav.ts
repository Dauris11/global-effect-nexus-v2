import {
  UsersRound,
  Building2,
  Images,
  ClipboardCheck,
  BarChart3,
  Bot,
  BookOpen,
  Bus,
  CalendarDays,
  Camera,
  GanttChartSquare,
  ClipboardList,
  DollarSign,
  FileScan,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  HandCoins,
  Gauge,
  Inbox,
  ListTodo,
  LayoutDashboard,
  Landmark,
  Mail,
  Home,
  Library,
  Map,
  Megaphone,
  MoreHorizontal,
  MonitorPlay,
  Package,
  Presentation,
  ReceiptText,
  Settings,
  ScanSearch,
  Sparkles,
  Star,
  UserCog,
  UserPlus,
  Wrench,
  FileCheck2,
  FileWarning,
  Receipt,
  ScrollText,
  Users,
  Utensils,
  Wallet, Fuel } from "@/components/ui/icon";

import {
  GRUPOS_CONTABLES,
  MODULOS_CONTABLES,
  modulosDeGrupo,
  type ModuloContable,
} from "@/lib/contabilidad/modulos";
import { modulosVisibles, type AccesoDeHref } from "@/lib/nav-modulos";
import { PERMISOS_DE_REPORTES } from "@/lib/reportes";
import { PERMISOS_SEGUIR_PROFESORES, PERMISOS_VER_RECLUTAMIENTO, PERMISOS_VER_EVIDENCIAS } from "@/lib/profesores-habitudes";
import type { Permiso, Rol } from "@/lib/rbac";
import { tienePermiso } from "@/lib/rbac";

/**
 * Menús de la barra lateral, uno por rol (sección 3 del inventario).
 *
 * El menú tiene DOS niveles, porque la barra lateral también los tiene: un
 * raíl de iconos con las áreas del rol y, al lado, un panel con las secciones
 * y los enlaces del área elegida. Antes era un solo nivel con grupos
 * plegables; el modelo cambia, las rutas y los permisos no.
 *
 *   AreaNav   → un icono del raíl (Académico, Patrocinadores, Finanzas…)
 *   SeccionNav → un encabezado dentro del panel; sin `etiqueta`, los enlaces
 *                van sueltos arriba del todo
 *   ItemNav   → un enlace a una ruta real
 *
 * `etiqueta` es siempre una clave de `messages/*.json` bajo el espacio `nav`,
 * nunca texto literal.
 *
 * `permiso` es opcional y ahí está la diferencia importante respecto al
 * inventario: aquel describe un menú de administrador con Contabilidad
 * dentro, pero en la base de datos `admin` no tiene `finanzas.leer`. En vez de mantener dos menús casi
 * idénticos, el de administración se declara completo y cada entrada sensible
 * se marca con su permiso: `owner` las ve todas y `admin` solo las que
 * le corresponden. Así el menú nunca ofrece una puerta que el servidor va a
 * cerrar. Un área que se queda sin ninguna entrada no llega a dibujar su
 * icono en el raíl.
 */

export type ItemNav = {
  /** Clave de traducción dentro del espacio `nav`. */
  etiqueta: string;
  href: string;
  icono: React.ComponentType<{ className?: string }>;
  /**
   * La entrada solo se dibuja cuando la persona tiene este permiso. Debe ser el
   * mismo que la pantalla exige con `requerirPermiso`: así lo que el menú
   * ofrece y lo que la página deja abrir nunca se contradicen, y la pantalla
   * de permisos puede decir qué módulos ve cada rol sin otra lista aparte.
   */
  permiso?: Permiso;
  /** Como `permiso`, pero basta con tener UNO (pantallas con pestañas por permiso). */
  algunPermiso?: readonly Permiso[];
  /**
   * Entrada que ve todo el que tenga el menú, sin permiso que la proteja. Es una
   * decisión y no un olvido: cada una lleva al lado el porqué (la pantalla es
   * de todos, o su acceso es por ROL y no por permiso). `scripts/` comprueba
   * que ninguna entrada quede sin `permiso`, `algunPermiso` ni `universal`.
   */
  universal?: boolean;
  /**
   * Fuera de la barra lateral y del menú «Más», pero dentro del buscador ⌘K (que
   * sigue filtrando por permiso). Es para lo que el rol usa poco: la regla 13 de
   * `ux-rules.md` limita el sidebar a 8 entradas y lo raro se busca.
   */
  soloBusqueda?: boolean;
  /** Va abajo del sidebar, separado y en gris (Calendario, Reportes, Configuración). */
  pie?: boolean;
  /** Rutas que también encienden esta entrada: las pestañas del módulo y sus detalles. */
  activoEn?: readonly string[];
  /** Distintivo numérico a la derecha: vencidos de Inicio o solicitudes que me tocan. */
  insignia?: "vencidos" | "solicitudes";
};

export type SeccionNav = {
  /** Encabezado dentro del panel. Sin él, los enlaces van al primer nivel. */
  etiqueta?: string;
  items: ItemNav[];
};

export type AreaNav = {
  /** Identificador estable del área: clave de React y del estado del raíl. */
  clave: string;
  /** Clave de traducción dentro del espacio `nav`. */
  etiqueta: string;
  icono: React.ComponentType<{ className?: string }>;
  secciones: SeccionNav[];
};

const MENU_ADMINISTRACION: AreaNav[] = [
  {
    clave: "inicio",
    etiqueta: "home",
    icono: Home,
    secciones: [
      {
        // Una sola entrada de inicio: Pendientes junta lo que antes eran la
        // bandeja, las tareas y la torre de control (tres pantallas con el
        // mismo trabajo). Cada pestaña se abre con `?tab=`.
        // Universal: la bandeja es el inicio del personal y cada pestaña
        // filtra por sus propios permisos dentro de la pantalla.
        items: [{ etiqueta: "home", href: "/inicio", icono: Home, universal: true }],
      },
    ],
  },
  // Cada programa en su módulo, por lo que tienen en común: la universidad (catálogo,
  // planes de estudio y notas), las clases propias de la Fundación (Global Effect 360) y
  // Habitudes con la Academia de Liderazgo.
  {
    clave: "academico",
    etiqueta: "academicModule",
    icono: GraduationCap,
    secciones: [
      {
        items: [
          // Catálogo universidad → carrera → plan de estudios: de aquí sale el avance de
          // cada becado en su carrera.
          {
            etiqueta: "universities",
            href: "/academico/universidades",
            icono: Landmark,
            permiso: "catalogo.leer",
          },
          {
            etiqueta: "uploadGrades",
            href: "/academico/calificaciones",
            icono: ScanSearch,
            permiso: "expedientes.escribir",
          },
        ],
      },
    ],
  },
  {
    clave: "global360",
    etiqueta: "global360",
    icono: Sparkles,
    secciones: [
      {
        items: [
          // La pantalla admite a quien gestiona (`academico.escribir`) o a quien
          // imparte (`docencia.impartir`); en el menú de administración manda
          // la primera, que es la que de verdad trae este rol.
          {
            etiqueta: "classes360",
            href: "/academico/global-effect-360",
            icono: Sparkles,
            permiso: "academico.escribir",
          },
          {
            etiqueta: "academic",
            href: "/academico/global-effect-360/materias",
            icono: Library,
            permiso: "academico.leer",
          },
          {
            etiqueta: "preenrollment",
            href: "/academico/global-effect-360/prematricula",
            icono: ClipboardList,
            permiso: "academico.escribir",
          },
          {
            etiqueta: "periods",
            href: "/academico/periodos",
            icono: CalendarDays,
            permiso: "academico.leer",
          },
        ],
      },
    ],
  },
  {
    clave: "habitudes",
    etiqueta: "habitudes",
    icono: BookOpen,
    secciones: [
      {
        items: [
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            permiso: "habitudes.recursos.leer",
          },
        ],
      },
      {
        etiqueta: "habitudes",
        items: [
          { etiqueta: "programTeachers", href: "/habitudes/profesores", icono: UsersRound, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
          { etiqueta: "prequalification", href: "/habitudes/visitas/precalificacion", icono: FileScan, algunPermiso: PERMISOS_VER_RECLUTAMIENTO },
          { etiqueta: "recruitment", href: "/habitudes/visitas/reclutamiento", icono: UserPlus, algunPermiso: PERMISOS_VER_RECLUTAMIENTO },
          { etiqueta: "schools", href: "/habitudes/liceos", icono: Building2, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
          { etiqueta: "teachersToday", href: "/habitudes/hoy", icono: UsersRound, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
          { etiqueta: "evidences", href: "/habitudes/evidencias", icono: Images, algunPermiso: PERMISOS_VER_EVIDENCIAS },
          { etiqueta: "impactReports", href: "/habitudes/reportes", icono: BarChart3, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
        ],
      },
      {
        etiqueta: "leadershipAcademy",
        items: [
          // Programas son proyectos del tablero y el Hub se unió a Materiales (dic 2026). Materiales se abre con
          // cualquiera de los dos permisos: la pantalla muestra Habitudes, Academias o ambas según cuál tenga.
          {
            etiqueta: "materials",
            href: "/habitudes/materiales",
            icono: Library,
            algunPermiso: ["habitudes.recursos.leer", "academico.leer"],
          },
        ],
      },
    ],
  },
  {
    clave: "expedientes",
    etiqueta: "records",
    icono: Users,
    secciones: [
      {
        items: [
          {
            etiqueta: "records",
            href: "/estudiantes/expedientes",
            icono: Users,
            permiso: "expedientes.leer",
          },
          { etiqueta: "paperRecords", href: "/estudiantes/expedientes/papel", icono: FileScan, permiso: "expedientes.escribir" },
          { etiqueta: "groupSignup", href: "/estudiantes/expedientes/registro", icono: UserPlus, permiso: "expedientes.escribir" },
          // Acciones del buscador ⌘K: no son pantallas del menú, son «hacer X» (docs/ux-rules.md).
          { etiqueta: "newFileAction", href: "/estudiantes/expedientes?accion=nuevo", icono: Users, permiso: "expedientes.escribir", soloBusqueda: true },
          { etiqueta: "newRequestAction", href: "/solicitudes?nuevo=1", icono: Inbox, universal: true, soloBusqueda: true },
          {
            etiqueta: "recruitmentBoard",
            // El tablero es una vista de Expedientes (20 dic 2026); la entrada queda para el buscador ⌘K.
            href: "/estudiantes/expedientes?vista=tablero",
            icono: Users,
            permiso: "expedientes.leer",
            soloBusqueda: true,
          },
          {
            etiqueta: "atRisk",
            href: "/estudiantes/en-riesgo",
            icono: HeartHandshake,
            permiso: "expedientes.leer",
          },
          { etiqueta: "sanctions", href: "/estudiantes/sanciones", icono: FileWarning, permiso: "expedientes.leer" },
        ],
      },
    ],
  },
  {
    clave: "patrocinadores",
    etiqueta: "sponsors",
    icono: HandCoins,
    secciones: [
      {
        items: [
          {
            etiqueta: "sponsorList",
            href: "/patrocinadores/lista",
            icono: HandCoins,
            permiso: "patrocinadores.leer",
          },
          {
            etiqueta: "scholarships",
            href: "/estudiantes/becas",
            icono: GraduationCap,
            permiso: "patrocinadores.leer",
          },
          // Las cartas de los becados a sus patrocinadores: antes solo se llegaba
          // por un botón de la lista, y lo que no está en un menú no se encuentra.
          {
            etiqueta: "sponsorLetters",
            href: "/patrocinadores/cartas",
            icono: Mail,
            permiso: "cartas.leer",
          },
          {
            etiqueta: "sponsorshipsToDecide",
            href: "/patrocinadores/por-decidir",
            icono: HandCoins,
            permiso: "patrocinios.decidir",
          },
        ],
      },
    ],
  },
  {
    clave: "operaciones",
    etiqueta: "admin",
    icono: ClipboardList,
    secciones: [
      {
        etiqueta: "admin",
        items: [
          // El resumen del módulo: cifras que llevan a cada pantalla y todos
          // los módulos que esta persona puede abrir. Universal, porque se
          // arma solo con lo que sus permisos habilitan.
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            universal: true,
          },
          // Primero: es lo que espera respuesta de alguien. Universal, porque
          // todo el personal puede pedir algo; lo que cada uno puede RESOLVER
          // lo decide la pantalla con los permisos de solicitudes.
          {
            etiqueta: "requests",
            href: "/solicitudes",
            icono: Inbox,
            universal: true,
          },
          {
            etiqueta: "tasks",
            href: "/proyectos/mis-tareas",
            icono: ListTodo,
            universal: true,
          },
          {
            etiqueta: "projects",
            href: "/proyectos/tablero",
            icono: FolderKanban,
            permiso: "operaciones.leer",
          },
          {
            etiqueta: "staff",
            href: "/configuracion/usuarios",
            icono: UserCog,
            permiso: "usuarios.administrar",
          },
          {
            etiqueta: "activityLog",
            href: "/reportes/registro-de-actividad",
            icono: ScrollText,
            permiso: "reportes.actividad",
          },
        ],
      },
      {
        etiqueta: "operations",
        items: [
          {
            etiqueta: "inventory",
            href: "/operaciones/inventario",
            icono: Package,
            permiso: "inventario.leer",
          },
          {
            etiqueta: "scanQr",
            href: "/operaciones/inventario/escanear",
            icono: Camera,
            permiso: "inventario.auditar",
          },
          {
            etiqueta: "monthlyServices",
            href: "/operaciones/servicios-mensuales",
            icono: CalendarDays,
            permiso: "operaciones.leer",
          },
          {
            etiqueta: "mealList",
            href: "/operaciones/comida",
            icono: Utensils,
            permiso: "operaciones.leer",
          },
          {
            etiqueta: "transport",
            href: "/operaciones/transporte",
            icono: Bus,
            permiso: "transporte.gestionar",
          },
        ],
      },
    ],
  },
  {
    // Reservado a contabilidad y owner; al developer solo le queda la entrada del módulo, sin datos (0236).
    clave: "finanzas",
    etiqueta: "finances",
    icono: DollarSign,
    secciones: [
      {
        // `contabilidad.leer` y no `finanzas.leer`: owner entra a
        // mirar (y a auditar), pero las acciones de escritura del módulo le
        // responden que no. `admin` no tiene ninguno de los dos. Los módulos
        // salen del registro del departamento, igual que el menú de contabilidad.
        items: [
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            permiso: "contabilidad.leer",
          },
          // Inicio contable (`/contabilidad`): lo que contabilidad tiene que hacer hoy. Declara el mismo permiso que la
          // pantalla para que la pestaña del módulo (que toma el acceso de aquí por `href`) se muestre solo a quien entra.
          {
            etiqueta: "accountingHome",
            href: "/contabilidad",
            icono: Home,
            // El developer entra a la misma dirección y ve solo el mapa del módulo, sin datos.
            algunPermiso: ["contabilidad.leer", "tecnico.contabilidad"],
          },
          ...MODULOS_CONTABLES.filter((modulo) => modulo.enAdministracion).map(itemDeModulo),
        ],
      },
    ],
  },
  {
    clave: "herramientas",
    etiqueta: "tools",
    icono: Sparkles,
    secciones: [
      {
        items: [
          // Universal: el calendario es de todo el personal (`requerirUsuario`);
          // cada quien ve y puede crear lo que sus permisos permiten.
          { etiqueta: "calendar", href: "/calendario", icono: CalendarDays, universal: true },
          {
            etiqueta: "meetings",
            href: "/calendario/reuniones",
            icono: Users,
            permiso: "reuniones.leer",
          },
          { etiqueta: "monthlyMeeting", href: "/calendario/reunion-mensual", icono: ClipboardCheck, permiso: "reuniones.pasar_lista" },
          // La línea de tiempo cierra su propia puerta (junta datos
          // académicos y de operaciones), pero se ofrece solo a quien
          // lleva operaciones: es el que la va a usar de verdad.
          {
            etiqueta: "timeline",
            href: "/proyectos/linea-de-tiempo",
            icono: GanttChartSquare,
            permiso: "operaciones.leer",
          },
          {
            etiqueta: "chatIaAdmin",
            href: "/chat-ia",
            icono: Bot,
            permiso: "ia.usar",
          },
          // Basta UNO de los permisos de sus secciones (ronda 4): `/reportes` lleva a la primera que la persona
          // puede abrir, y cada sección exige el suyo. La lista sale del registro, así no se desalinea.
          {
            etiqueta: "reports",
            href: "/reportes",
            icono: BarChart3,
            algunPermiso: PERMISOS_DE_REPORTES,
          },
          {
            etiqueta: "studentCost",
            href: "/reportes/costo-por-estudiante",
            icono: GraduationCap,
            permiso: "expedientes.costos.leer",
            soloBusqueda: true,
          },
          // Universal: `requerirRol(["admin", "owner"])`, o sea, acceso por
          // ROL y no por permiso; este menú ya es solo de esos dos roles.
          { etiqueta: "sitemap", href: "/sitemap", icono: Map, universal: true },
        ],
      },
    ],
  },
  {
    clave: "configuracion",
    etiqueta: "settings",
    icono: Settings,
    secciones: [
      {
        items: [
          { etiqueta: "settings", href: "/configuracion", icono: Settings, permiso: "configuracion.editar" },
          {
            etiqueta: "permissions",
            href: "/configuracion/permisos",
            icono: UserCog,
            permiso: "usuarios.administrar",
          },
          // La cara pública del sistema. Va con su permiso, que es el que la
          // migración 0015 creó para esto: `admin` y `owner` lo tienen,
          // y si alguna vez se le quita a uno, la entrada desaparece con él.
          {
            etiqueta: "homeAnnouncements",
            href: "/configuracion/anuncios",
            icono: Megaphone,
            permiso: "landing.administrar",
          },
          {
            etiqueta: "ia",
            href: "/configuracion/ia",
            icono: Bot,
            algunPermiso: ["servicios.leer", "ia.administrar", "ia.conocimiento", "tecnico.ia", "contabilidad.configurar"],
          },
          {
            etiqueta: "accountingSettings",
            href: "/configuracion/contabilidad",
            icono: Landmark,
            permiso: "contabilidad.leer",
            soloBusqueda: true,
          },
          // Herramientas del equipo de desarrollo. No suma un módulo al sidebar: vive como pestaña dentro de
          // Configuración (que ya va en el pie) y solo la ve quien tenga el permiso, igual que la pantalla.
          {
            etiqueta: "devTools",
            href: "/configuracion/herramientas-tecnicas",
            icono: Wrench,
            permiso: "tecnico.dev_panel",
          },
        ],
      },
    ],
  },
];

// Las pantallas del estudiante (`/portal/estudiante/*`) se abren por ROL
// (`requerirRol(["estudiante"])`), no por un permiso: por eso sus entradas son
// `universal`. Solo el chat de IA pide permiso, porque su pantalla lo comprueba.
//
// Ocho entradas como máximo (docs/ux-rules.md §13). Lo que se fundió: Aula
// virtual y Global Effect 360 son «Mis clases» y «Tareas»; Prematrícula se abre
// desde «Mis clases» y Reuniones desde el calendario. «Mi beca» se retiró (dic 2026):
// Comida, Transporte y Servicio mensual tienen entrada propia, como pidió la Fundación.
const MENU_ESTUDIANTE: AreaNav[] = [
  {
    clave: "panel",
    etiqueta: "home",
    icono: Home,
    secciones: [
      {
        items: [
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            universal: true,
          },
        ],
      },
    ],
  },
  {
    clave: "academico",
    etiqueta: "academicModule",
    icono: GraduationCap,
    secciones: [
      {
        items: [
          {
            etiqueta: "myClasses",
            href: "/portal/estudiante/clases",
            icono: BookOpen,
            universal: true,
          },
          {
            etiqueta: "tasks",
            href: "/portal/estudiante/tareas",
            icono: ClipboardCheck,
            universal: true,
          },
          // Ahí está el índice académico, que es lo que decide la beca, y las
          // notas finales de 360.
          {
            etiqueta: "grades",
            href: "/portal/estudiante/calificaciones",
            icono: Star,
            universal: true,
          },
        ],
      },
    ],
  },
  {
    clave: "agenda",
    etiqueta: "agenda",
    icono: CalendarDays,
    secciones: [
      {
        items: [
          {
            etiqueta: "calendar",
            href: "/portal/estudiante/calendario",
            icono: CalendarDays,
            universal: true,
          },
          // Comida y transporte, lo que usa a diario, cada uno por su lado (regla 16).
          // El transporte se ve aunque su zona no lo use: la pantalla lo explica.
          // Las tres son de la beca: un estudiante externo de 360 no las ve (`beca.beneficios`, 0184).
          { etiqueta: "meals", href: "/portal/estudiante/comida", icono: Utensils, permiso: "beca.beneficios" },
          { etiqueta: "transport", href: "/portal/estudiante/transporte", icono: Bus, permiso: "beca.beneficios" },
          // Servicio y reunión del mes: lo que decide si conserva la beca, con su evidencia.
          {
            etiqueta: "monthlyService",
            href: "/portal/estudiante/servicio-mensual",
            icono: HeartHandshake,
            permiso: "beca.beneficios",
          },
          { etiqueta: "sanctions", href: "/portal/estudiante/sanciones", icono: FileWarning, permiso: "beca.beneficios" },
          // Trámites con administración: constancias, cartas, citas y
          // permisos. Va en la agenda porque casi todo lo que pide tiene
          // fecha, y la cita aprobada aparece en su calendario.
          {
            etiqueta: "myRequests",
            href: "/portal/estudiante/solicitudes",
            icono: Inbox,
            universal: true,
          },
          // Fuera del sidebar (máximo 8) pero buscables con ⌘K: se llega por Mi
          // beca y el calendario, y no deben quedar inalcanzables.
          {
            etiqueta: "meetings",
            href: "/calendario/reuniones",
            icono: Users,
            permiso: "reuniones.leer",
            soloBusqueda: true,
          },
          {
            etiqueta: "preenrollment",
            href: "/portal/estudiante/prematricula",
            icono: Library,
            universal: true,
            soloBusqueda: true,
          },
        ],
      },
    ],
  },
  {
    clave: "ia",
    etiqueta: "chatIa",
    icono: Bot,
    secciones: [
      {
        items: [
          {
            etiqueta: "chatIa",
            href: "/portal/estudiante/chat",
            icono: Bot,
            permiso: "ia.usar",
          },
        ],
      },
    ],
  },
];

const MENU_DOCENTE: AreaNav[] = [
  {
    clave: "panel",
    etiqueta: "home",
    icono: Home,
    secciones: [
      {
        items: [
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            permiso: "docencia.impartir",
          },
        ],
      },
    ],
  },
  {
    clave: "academico",
    etiqueta: "academicModule",
    icono: Sparkles,
    secciones: [
      {
        items: [
          // Une «Clases de 360» y «Asignación de materias»: el docente piensa en
          // sus clases, no en de qué programa vienen.
          {
            etiqueta: "myClasses",
            href: "/portal/profesor/clases",
            icono: Library,
            permiso: "docencia.impartir",
          },
          // La cola de todo lo que espera nota, sin entrar clase por clase.
          {
            etiqueta: "submissionsToGrade",
            href: "/portal/profesor/por-calificar",
            icono: FileCheck2,
            permiso: "docencia.impartir",
          },
        ],
      },
    ],
  },
  {
    clave: "habitudes",
    etiqueta: "habitudes",
    icono: BookOpen,
    secciones: [
      {
        items: [
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            permiso: "habitudes.recursos.leer",
          },
        ],
      },
    ],
  },
  {
    clave: "agenda",
    etiqueta: "agenda",
    icono: CalendarDays,
    secciones: [
      {
        items: [
          // Universal: el calendario es de todo el personal (`requerirUsuario`).
          { etiqueta: "calendar", href: "/calendario", icono: CalendarDays, universal: true },
          {
            etiqueta: "meetings",
            href: "/calendario/reuniones",
            icono: Users,
            permiso: "reuniones.leer",
          },
          { etiqueta: "monthlyMeeting", href: "/calendario/reunion-mensual", icono: ClipboardCheck, permiso: "reuniones.pasar_lista" },
          // La línea de tiempo cierra su propia puerta (junta datos
          // académicos y de operaciones), pero se ofrece solo a quien
          // lleva operaciones: es el que la va a usar de verdad.
          {
            etiqueta: "timeline",
            href: "/proyectos/linea-de-tiempo",
            icono: GanttChartSquare,
            permiso: "operaciones.leer",
            soloBusqueda: true,
          },
          // El docente pide material o gastos de su curso por aquí. Universal:
          // cualquiera con sesión puede pedir algo.
          {
            etiqueta: "requests",
            href: "/solicitudes",
            icono: Inbox,
            universal: true,
          },
          // Tienen `rendicion.enviar` y la pantalla ya existía, pero solo la
          // alcanzaba Contabilidad: quien gasta por la Fundación no tenía por
          // dónde rendir la factura.
          {
            etiqueta: "expenseReports",
            href: "/operaciones/rendiciones",
            icono: Receipt,
            permiso: "rendicion.enviar",
            soloBusqueda: true,
          },
        ],
      },
    ],
  },
];

/**
 * Menú del programa Habitudes.
 *
 * Su trabajo es el hub de Habitudes y postular candidatos (una solicitud que
 * aprueba administración). En cuanto el estudiante pasa a activo, el
 * expediente es de administración y esta cuenta deja de verlo. Lleva además
 * su torre, el calendario y las reuniones, porque ahí le llega lo que otros
 * roles le asignan o le convocan.
 */
// El Hub dejó de ser una página con pestañas: cada pestaña es una entrada del
// sidebar (Recursos, Registrar visita, Evidencias). El director agrega Liceos,
// Equipo y Reportes de impacto. Máximo 8 entradas visibles (ux-rules §13): lo
// que el rol usa poco queda `soloBusqueda`.
const ENTRADAS_HABITUDES: ItemNav[] = [
  // El hub exige `habitudes.recursos.leer` (el guard de la pantalla es el mismo):
  // quien no lo tiene no ve la entrada, ni entra por la URL.
  { etiqueta: "home", href: "/inicio", icono: Home, permiso: "habitudes.recursos.leer" },
  { etiqueta: "materials", href: "/habitudes/materiales", icono: Library, algunPermiso: ["habitudes.recursos.leer", "academico.leer"] },
  {
    etiqueta: "logVisit",
    href: "/habitudes/visitas/registrar",
    icono: Camera,
    permiso: "habitudes.evidencias.subir",
  },
  { etiqueta: "prequalification", href: "/habitudes/visitas/precalificacion", icono: FileScan, algunPermiso: PERMISOS_VER_RECLUTAMIENTO },
  {
    etiqueta: "recruitment",
    href: "/habitudes/visitas/reclutamiento",
    icono: UserPlus,
    algunPermiso: PERMISOS_VER_RECLUTAMIENTO,
  },
  { etiqueta: "evidences", href: "/habitudes/evidencias", icono: Images, algunPermiso: PERMISOS_VER_EVIDENCIAS },
];

const ENTRADAS_AGENDA_HABITUDES = (soloBusquedaAgenda: boolean): ItemNav[] => [
  // Postular a un candidato ES una solicitud (`alta_expediente`) que aprueba
  // administración: no hay lista de expedientes que ver.
  {
    etiqueta: "requests",
    href: "/solicitudes",
    icono: Inbox,
    universal: true,
    soloBusqueda: soloBusquedaAgenda,
  },
  // Tienen `rendicion.enviar` y la pantalla ya existía, pero solo la alcanzaba
  // Contabilidad: quien gasta por la Fundación no tenía por dónde rendir la factura.
  {
    etiqueta: "expenseReports",
    href: "/operaciones/rendiciones",
    icono: Receipt,
    permiso: "rendicion.enviar",
    soloBusqueda: soloBusquedaAgenda,
  },
  { etiqueta: "calendar", href: "/calendario", icono: CalendarDays, universal: true, soloBusqueda: soloBusquedaAgenda },
  // Una reunión a la que los convocan se encuentra aquí y no escribiendo la dirección.
  { etiqueta: "meetings", href: "/calendario/reuniones", icono: Users, permiso: "reuniones.leer" },
  { etiqueta: "monthlyMeeting", href: "/calendario/reunion-mensual", icono: ClipboardCheck, permiso: "reuniones.pasar_lista" },
];

const MENU_HABITUDES: AreaNav[] = [
  {
    clave: "habitudes",
    etiqueta: "habitudes",
    icono: Sparkles,
    secciones: [{ items: [...ENTRADAS_HABITUDES, ...ENTRADAS_AGENDA_HABITUDES(false)] }],
  },
];

/**
 * El director supervisa a los facilitadores: lo mismo que el profesor más Liceos
 * (última visita y estado), Equipo (visitas del mes) y Reportes de impacto. Para
 * no pasar de 8 entradas, Solicitudes, Rendiciones y Calendario pasan a ⌘K.
 */
const MENU_DIR_HABITUDES: AreaNav[] = [
  {
    clave: "habitudes",
    etiqueta: "habitudes",
    icono: Sparkles,
    secciones: [
      {
        items: [
          ...ENTRADAS_HABITUDES,
          { etiqueta: "schools", href: "/habitudes/liceos", icono: Building2, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
          { etiqueta: "programTeachers", href: "/habitudes/profesores", icono: UsersRound, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
          { etiqueta: "teachersToday", href: "/habitudes/hoy", icono: UsersRound, algunPermiso: PERMISOS_SEGUIR_PROFESORES },
          {
            etiqueta: "impactReports",
            href: "/habitudes/reportes",
            icono: BarChart3,
            algunPermiso: PERMISOS_SEGUIR_PROFESORES,
          },
          ...ENTRADAS_AGENDA_HABITUDES(true),
        ],
      },
    ],
  },
];

/**
 * Menú de Contabilidad: estructurado en áreas funcionales por ciclo contable
 * más las herramientas operativas institucionales (Calendario, Reuniones, Chat IA).
 * Cada área se dibuja con su icono y encabezado en la barra lateral.
 */
/**
 * El director supervisa a los facilitadores: su entrada a `/habitudes` abre en
 * la pestaña de supervisión (mapa de liceos, visitas, evidencias por auditar),
 * no en los recursos, y así se llama en su menú.
 */
const MENU_CONTABILIDAD: AreaNav[] = [
  {
    clave: "contab_general",
    etiqueta: "contabGroups.general",
    icono: BookOpen,
    secciones: [
      {
        items: [
          {
            etiqueta: "home",
            href: "/inicio",
            icono: Home,
            permiso: "contabilidad.leer",
          },
          ...modulosDeGrupo("general").map(itemDeModulo),
        ],
      },
    ],
  },
  {
    clave: "contab_tesoreria",
    etiqueta: "contabGroups.tesoreria",
    icono: Landmark,
    secciones: [
      {
        items: modulosDeGrupo("tesoreria").map(itemDeModulo),
      },
    ],
  },
  {
    clave: "contab_ingresos",
    etiqueta: "contabGroups.ingresos",
    icono: HandCoins,
    secciones: [
      {
        items: modulosDeGrupo("ingresos").map(itemDeModulo),
      },
    ],
  },
  {
    clave: "contab_gastos",
    etiqueta: "contabGroups.gastos",
    icono: ReceiptText,
    secciones: [
      {
        items: modulosDeGrupo("gastos").map(itemDeModulo),
      },
    ],
  },
  {
    clave: "contab_activos",
    etiqueta: "contabGroups.activos",
    icono: Package,
    secciones: [
      {
        items: modulosDeGrupo("activos").map(itemDeModulo),
      },
    ],
  },
  {
    clave: "contab_gestion",
    etiqueta: "tools",
    icono: Sparkles,
    secciones: [
      {
        items: [
          ...modulosDeGrupo("departamento").map(itemDeModulo),
          { etiqueta: "calendar", href: "/calendario", icono: CalendarDays, universal: true },
          { etiqueta: "meetings", href: "/calendario/reuniones", icono: Users, permiso: "reuniones.leer" },
          { etiqueta: "monthlyMeeting", href: "/calendario/reunion-mensual", icono: ClipboardCheck, permiso: "reuniones.pasar_lista" },
          { etiqueta: "chatIaAdmin", href: "/chat-ia", icono: Bot, permiso: "ia.usar" },
        ],
      },
    ],
  },
];

function itemDeModulo(modulo: ModuloContable): ItemNav {
  return {
    etiqueta: modulo.etiqueta,
    href: modulo.href,
    icono: modulo.icono,
    permiso: modulo.permiso,
    universal: modulo.universal,
  };
}

/**
 * Menú exclusivo del chofer institucional: cabina de mando móvil y directa.
 */
const MENU_CHOFER: AreaNav[] = [
  {
    clave: "chofer",
    etiqueta: "transport",
    icono: Bus,
    secciones: [
      {
        items: [
          {
            etiqueta: "driverDashboard",
            href: "/portal/chofer",
            icono: Bus,
            permiso: "transporte.operar",
          },
          // Ni solicitudes, ni gastos, ni combustible (23 dic 2026): el chofer no hace trámites en el portal; el
          // combustible lo registra contabilidad en `/contabilidad/combustible`.
          // Las reuniones a las que lo convocan; ya no la torre de control ni el
          // calendario corporativo, que no son de alguien al volante.
          { etiqueta: "meetings", href: "/calendario/reuniones", icono: Users, permiso: "reuniones.leer" },
          { etiqueta: "monthlyMeeting", href: "/calendario/reunion-mensual", icono: ClipboardCheck, permiso: "reuniones.pasar_lista" },
        ],
      },
    ],
  },
];

/**
 * Lo que se suma al menú cuando a una persona se le habilita una función que
 * su rol no trae. Hoy, la docencia: un profesor de Habitudes al que se le dio
 * `docencia.impartir` ve su portal de profesor y sus clases de 360 sin dejar
 * de ser de Habitudes.
 */
const AREA_DOCENCIA: AreaNav = {
  clave: "docencia",
  etiqueta: "teacherPortal",
  icono: BookOpen,
  secciones: [
    {
      items: [
        {
          etiqueta: "home",
          href: "/inicio",
          icono: Home,
          permiso: "docencia.impartir",
        },
        {
          etiqueta: "myClasses",
          href: "/portal/profesor/clases",
          icono: Library,
          permiso: "docencia.impartir",
        },
        {
          etiqueta: "submissionsToGrade",
          href: "/portal/profesor/por-calificar",
          icono: FileCheck2,
          permiso: "docencia.impartir",
        },
      ],
    },
  ],
};

// Solo `owner`: el tablero de Dirección/Junta va primero y la bandeja sigue debajo.
const MENU_SUPER_ADMIN: AreaNav[] = [
  {
    clave: "inicio",
    etiqueta: "home",
    icono: Home,
    // Universal: `requerirRol(["owner"])`. Es acceso por ROL (Dirección/Junta),
    // no un permiso que se reparta; el menú ya es solo de ese rol.
    secciones: [
      {
        items: [{ etiqueta: "home", href: "/inicio", icono: Home, universal: true }],
      },
    ],
  },
  ...MENU_ADMINISTRACION,
];

const AREAS_POR_CAPACIDAD: readonly { permiso: Permiso; area: AreaNav }[] = [
  { permiso: "docencia.impartir", area: AREA_DOCENCIA },
  { permiso: "habitudes.evidencias.subir", area: { clave: "visitasHabitudes", etiqueta: "habitudes", icono: Sparkles, secciones: [{ items: ENTRADAS_HABITUDES }] } },
  {
    permiso: "cartas.leer",
    area: { clave: "cartas", etiqueta: "sponsorLetters", icono: Mail, secciones: [{ items: [{ etiqueta: "sponsorLetters", href: "/patrocinadores/cartas", icono: Mail, permiso: "cartas.leer" }] }] },
  },
];

const MENU_POR_ROL: Record<Rol, AreaNav[]> = {
  owner: MENU_SUPER_ADMIN,
  developer: MENU_SUPER_ADMIN,
  admin: MENU_ADMINISTRACION,
  docente: MENU_DOCENTE,
  estudiante: MENU_ESTUDIANTE,
  contabilidad: MENU_CONTABILIDAD,
  habitudes: MENU_HABITUDES,
  dir_habitudes: MENU_DIR_HABITUDES,
  chofer: MENU_CHOFER,
};

/**
 * Menú del rol, ya sin las entradas que su permiso no admite. Las secciones que se quedan sin ninguna entrada
 * desaparecen, y las áreas que se quedan sin ninguna sección tampoco llegan al
 * raíl: un icono que abre un panel vacío es peor que no tener el icono.
 */
export function menuDe(
  rol: Rol,
  /**
   * Permisos efectivos de la persona (rol + excepciones). Sin ellos se usa el
   * reparto de fábrica del rol, que es lo que necesitan los catálogos por rol.
   */
  permisos?: ReadonlySet<Permiso>,
): AreaNav[] {
  const puede = (permiso: Permiso) =>
    permisos ? permisos.has(permiso) : tienePermiso(rol, permiso);

  const base = MENU_POR_ROL[rol];
  const hrefsBase = new Set(base.flatMap(itemsDeArea).map((item) => item.href));
  const habilitadas = AREAS_POR_CAPACIDAD.filter(
    ({ permiso, area }) =>
      permisos?.has(permiso) &&
      area.secciones.flatMap((s) => s.items).some((i) => !hrefsBase.has(i.href)),
    // Solo lo que su menú no trae ya: si no, la misma pantalla saldría dos veces en el buscador.
  ).map(({ area }) => ({ ...area, secciones: area.secciones.map((s) => ({ ...s, items: s.items.filter((i) => !hrefsBase.has(i.href)) })) }));

  // `/inicio` es la única entrada de inicio de TODOS los roles: las áreas heredadas traen cada una
  // su propia «Inicio», así que se queda la primera y las demás se descartan. Un rol sin ninguna
  // (Habitudes, chofer) la recibe al principio.
  let hayInicio = false;
  const sinInicioRepetido = (item: ItemNav) => {
    if (item.href !== "/inicio") return true;
    if (hayInicio) return false;
    hayInicio = true;

    return true;
  };

  const areas = [...base, ...habilitadas]
    .map((area) => ({
      ...area,
      secciones: area.secciones
        .map((seccion) => ({
          ...seccion,
          // La visibilidad se DERIVA del permiso: no hay otra lista que
          // configurar. Quien no puede abrir un módulo, no lo ve.
          items: seccion.items.filter(
            (item) =>
              (!item.permiso || puede(item.permiso)) &&
              (!item.algunPermiso || item.algunPermiso.some(puede)) &&
              sinInicioRepetido(item),
          ),
        }))
        .filter((seccion) => seccion.items.length > 0),
    }))
    .filter((area) => area.secciones.length > 0);

  return hayInicio ? areas : [AREA_INICIO, ...areas];
}

const AREA_INICIO: AreaNav = {
  clave: "inicio",
  etiqueta: "home",
  icono: Home,
  secciones: [{ items: [{ etiqueta: "home", href: "/inicio", icono: Home, universal: true }] }],
};

/** Lo que protege cada pantalla, buscado por `href` en el menú completo (el permiso no se repite en la config de módulos). */
// Un objeto y no un `Map`: en este archivo `Map` es el icono de lucide.
let accesos: Record<string, AccesoDeHref> | null = null;
export function accesoDeHref(href: string): AccesoDeHref {
  if (!accesos) {
    const lectura: Record<string, AccesoDeHref> = {};
    for (const r of Object.keys(MENU_POR_ROL) as Rol[]) {
      for (const item of itemsDeTodoElMenu(r)) {
        const actual = lectura[item.href];
        // Si el mismo href aparece en varios menús, gana el más permisivo (universal) y, si no, el primero.
        if (!actual || (item.universal && !actual.universal)) {
          lectura[item.href] = { permiso: item.permiso, algunPermiso: item.algunPermiso, universal: item.universal };
        }
      }
    }
    accesos = lectura;
  }

  return accesos[href];
}

/**
 * El sidebar tal como se dibuja: un enlace por MÓDULO (≤ 9, más Calendario/Reuniones/Reportes/Configuración abajo, en gris),
 * con las antiguas entradas como pestañas dentro de cada uno. El menú completo (`menuDe`) sigue siendo el
 * índice del buscador ⌘K: allí están TODAS las rutas.
 */
export function menuVisibleDe(rol: Rol, permisos?: ReadonlySet<Permiso>, ocultas?: ReadonlySet<string>): AreaNav[] {
  const puede = (permiso: Permiso) => (permisos ? permisos.has(permiso) : tienePermiso(rol, permiso));
  const modulos = modulosVisibles(rol, { acceso: accesoDeHref, puede, ocultas });
  const aItem = (m: (typeof modulos)[number]): ItemNav => ({
    etiqueta: `m.${m.etiqueta}`,
    href: m.href,
    icono: m.icono,
    // La pantalla de cada pestaña ya exige su permiso; el módulo se muestra si alguna se puede abrir.
    universal: true,
    pie: m.pie,
    insignia: m.insignia,
    activoEn: m.pestanasVisibles.flatMap((t) => [t.href, ...(t.activoEn ?? [])]),
  });
  const area = (clave: string, items: ItemNav[]): AreaNav[] =>
    items.length > 0 ? [{ clave, etiqueta: "", icono: Home, secciones: [{ items }] }] : [];

  return [
    ...area("principal", modulos.filter((m) => !m.pie).map(aItem)),
    ...area("pie", modulos.filter((m) => m.pie).map(aItem)),
  ];
}

/**
 * Entradas sin `permiso` ni `universal` de un menú: debe devolver vacío. Lo usa
 * el script de verificación para que una entrada nueva no se cuele sin decidir
 * quién puede verla.
 */
export function itemsSinDeclarar(rol: Rol): ItemNav[] {
  return itemsDeTodoElMenu(rol).filter(
    (item) => !item.permiso && !item.algunPermiso && !item.universal,
  );
}

/**
 * Las entradas del menú de un rol que este permiso abre, para que la pantalla
 * de permisos diga qué módulos enciende cada interruptor. Sin repetir: una
 * misma ruta puede salir en dos áreas.
 */
export function modulosQueHabilita(rol: Rol, permiso: Permiso): ItemNav[] {
  const vistos = new Set<string>();

  return itemsDeTodoElMenu(rol).filter((item) => {
    const depende = item.permiso === permiso || item.algunPermiso?.includes(permiso);
    if (!depende || vistos.has(item.href)) return false;
    vistos.add(item.href);
    return true;
  });
}

/** Todo lo que el rol puede llegar a ver, sin filtrar: base + áreas por capacidad. */
export function itemsDeTodoElMenu(rol: Rol): ItemNav[] {
  return [...MENU_POR_ROL[rol], ...AREAS_POR_CAPACIDAD.map(({ area }) => area)].flatMap(
    itemsDeArea,
  );
}

/** Todos los enlaces de un área, sin sus secciones. */
export function itemsDeArea(area: AreaNav): ItemNav[] {
  return area.secciones.flatMap((seccion) => seccion.items);
}

/** Una ruta está activa si coincide o si es un ancestro con `/` de por medio. */
export function esRutaActiva(ruta: string, href: string): boolean {
  return ruta === href || ruta.startsWith(`${href}/`);
}

/**
 * Área a la que pertenece la ruta actual, para que el raíl marque la suya al
 * entrar por URL directa. Gana la coincidencia más específica: sin ordenar por
 * longitud, `/academico/global-effect-360/materias` casaría con cualquier entrada que empiece
 * por `/academico`.
 */
export function areaDeRuta(rol: Rol, ruta: string): AreaNav | null {
  const candidatos = menuDe(rol)
    .flatMap((area) =>
      itemsDeArea(area)
        .filter((item) => esRutaActiva(ruta, item.href))
        .map((item) => ({ area, href: item.href })),
    )
    .sort((a, b) => b.href.length - a.href.length);

  return candidatos[0]?.area ?? null;
}

/** Dónde está la persona dentro del menú: para las migas de pan. */
export type MigaRuta = {
  area: AreaNav;
  seccion: SeccionNav;
  item: ItemNav;
  /** La ruta es más profunda que la entrada del menú (una ficha, un detalle). */
  esDetalle: boolean;
};

/** Área › sección › entrada de la ruta actual, con la coincidencia más específica. */
export function migasDeRuta(
  rol: Rol,
  ruta: string,
  permisos?: ReadonlySet<Permiso>,
): MigaRuta | null {
  const candidatos = menuDe(rol, permisos).flatMap((area) =>
    area.secciones.flatMap((seccion) =>
      seccion.items
        .filter((item) => esRutaActiva(ruta, item.href))
        .map((item) => ({ area, seccion, item })),
    ),
  );
  const mejor = candidatos.sort((a, b) => b.item.href.length - a.item.href.length)[0];

  return mejor ? { ...mejor, esDetalle: ruta !== mejor.item.href } : null;
}

/**
 * Clave de traducción del título de la página actual, buscando la ruta más
 * específica que case.
 */
export function tituloDeRuta(rol: Rol, ruta: string): string | null {
  const candidatos = menuDe(rol)
    .flatMap(itemsDeArea)
    .filter((item) => esRutaActiva(ruta, item.href))
    .sort((a, b) => b.href.length - a.href.length);

  return candidatos[0]?.etiqueta ?? null;
}

/**
 * ────────────────────────────────────────────────────────────────────────────
 * PESTAÑAS DEL MÓVIL (barra inferior).
 *
 * En el teléfono la barra lateral no está: abajo hay cinco pestañas, como en
 * una app, y la quinta es "Más", que abre el menú completo en una hoja. Las
 * cuatro primeras salen de aquí y no del componente, para que la barra y el
 * menú no puedan contradecirse: cada pestaña es un ítem que el rol ya tiene en
 * `menuDe`, con su permiso ya filtrado.
 * ────────────────────────────────────────────────────────────────────────────
 */

export type PestanaMovil =
  | { tipo: "enlace"; etiqueta: string; href: string; icono: ItemNav["icono"] }
  | { tipo: "mas"; etiqueta: string; icono: ItemNav["icono"] };

/**
 * Lo que más se abre, en orden, para el personal. Se toman los cuatro primeros
 * que el rol tenga en su menú; si tiene menos, se completa con su menú en el
 * orden de siempre. La entrada de cada portal va primero: es "Inicio".
 */
const PRIORIDAD_MOVIL = [
  "/inicio",
  // El profesor marca su clase y sube la evidencia desde Evidencias: va antes que Materiales.
  "/habitudes/visitas/registrar",
  "/habitudes/evidencias",
  "/portal/profesor/clases",
  "/portal/profesor/por-calificar",
  // Administración vive en Estudiantes; antes le salía Materiales de Habitudes.
  "/estudiantes/expedientes",
  "/solicitudes",
  "/habitudes/materiales",
  "/calendario",
  "/academico/global-effect-360",
  "/contabilidad/asientos",
  "/contabilidad/bancos",
];

/** Etiqueta corta para la pestaña: en 11 px "Portal administrativo" no cabe. */
const ETIQUETA_CORTA: Record<string, string> = {
  "/inicio": "home",
  "/portal/estudiante/clases": "classesShort",
  "/habitudes/visitas/registrar": "visitShort",
  "/portal/profesor/clases": "classesShort",
  "/portal/profesor/por-calificar": "toGradeShort",
  "/portal/estudiante/solicitudes": "requests",
  "/solicitudes": "requests",
  "/operaciones/inventario": "inventory",
  "/operaciones/inventario/escanear": "scanQr",
};

/**
 * Estudiante: Inicio · Clases · Tareas · Comida · Más (sin botón central: el
 * estudiante viene a ver qué entregar, entregarlo, ver sus notas y apuntarse al almuerzo).
 *
 * «Más» abre el menú completo, donde están Calificaciones, Transporte, Servicio mensual, Calendario,
 * Solicitudes y el chat. El perfil sigue en el menú del avatar de la barra de
 * arriba.
 */
export function pestanasMoviles(
  rol: Rol,
  /** Permisos efectivos: sin ellos las pestañas seguían el reparto de fábrica. */
  permisos?: ReadonlySet<Permiso>,
): PestanaMovil[] {
  const items = menuDe(rol, permisos).flatMap(itemsDeArea);
  // Un objeto y no un `Map`: en este archivo `Map` es el icono de lucide.
  const porHref: Record<string, ItemNav> = Object.fromEntries(
    items.map((item) => [item.href, item]),
  );
  const mas: PestanaMovil = { tipo: "mas", etiqueta: "more", icono: MoreHorizontal };

  const enlace = (item: ItemNav): PestanaMovil => ({
    tipo: "enlace",
    etiqueta: ETIQUETA_CORTA[item.href] ?? item.etiqueta,
    href: item.href,
    icono: item.icono,
  });

  if (rol === "estudiante") {
    const deseadas = [
      "/inicio",
      "/portal/estudiante/clases",
      "/portal/estudiante/tareas",
      // La comida se pide cada mañana antes del cierre: a un toque, no dentro de «Más».
      "/portal/estudiante/comida",
    ];

    return [
      ...deseadas.flatMap((href) => {
        const item = porHref[href];
        return item ? [enlace(item)] : [];
      }),
      mas,
    ];
  }

  // Evidencias es pestaña de quien las sube; quien solo las revisa (Administración) conserva las suyas y la abre en «Más».
  const subeEvidencias = Boolean(porHref["/habitudes/visitas/registrar"]);
  const elegidas = PRIORIDAD_MOVIL.filter((href) => porHref[href] && (href !== "/habitudes/evidencias" || subeEvidencias));
  for (const item of items) {
    if (elegidas.length >= 4) break;
    if (!elegidas.includes(item.href)) elegidas.push(item.href);
  }

  return [...elegidas.slice(0, 4).map((href) => enlace(porHref[href])), mas];
}
