import { PERMISOS_SEGUIR_PROFESORES } from "@/lib/profesores-habitudes";
import {
  Activity,
  BookOpenCheck,
  Bot,
  Bus,
  CalendarCheck,
  ClipboardList,
  FolderKanban,
  GraduationCap,
  HandCoins,
  Inbox,
  LayoutDashboard,
  Library,
  Package,
  Sparkles,
  UserRoundPlus,
  UsersRound,
  Video,
  Wallet,
  type LucideIcon,
} from "@/components/ui/icon";
import { esPermisoContable, esRolTotal, usuarioTieneAlgunPermiso, usuarioTienePermiso, veLoAcademicoDeTodos, type Permiso, type Rol, type UsuarioConPermisos } from "@/lib/rbac";

/**
 * Las secciones de Reportes: el menú lateral interno enseña los grupos y las pestañas, los reportes del grupo abierto.
 *
 * `acceso` es EXACTAMENTE lo que exige la página de cada sección: el menú solo deriva de ahí, no abre ni cierra
 * nada por su cuenta. Finanzas no está: leía `transaccion`, vacía desde la 0036 (lo financiero vive en
 * Contabilidad › Reportes).
 */
export type ClaveReporte =
  | "resumen"
  | "estudiantes"
  | "costos"
  | "becas"
  | "clasesServicios"
  | "academico"
  | "g360"
  | "materias"
  | "patrocinadores"
  | "operaciones"
  | "transporte"
  | "reuniones"
  | "solicitudes"
  | "inventario"
  | "habitudes"
  | "equipo"
  | "ia"
  | "actividad";

/**
 * Los reportes por tipo (28 dic 2026): con dieciocho entradas seguidas nadie encontraba la suya. Agrupar no da ni quita
 * acceso: cada reporte sigue con su permiso y su URL, y un grupo sale si la persona abre alguno de los suyos.
 */
export type GrupoReporte = "resumen" | "estudiantes" | "clases" | "fundacion" | "equipo" | "sistema";

export const ICONO_GRUPO: Record<GrupoReporte, LucideIcon> = {
  resumen: LayoutDashboard,
  estudiantes: GraduationCap,
  clases: Library,
  fundacion: HandCoins,
  equipo: UsersRound,
  sistema: Activity,
};

export type AccesoReporte = { rolTotal: true } | { permiso: Permiso; roles?: readonly Rol[] } | { algunPermiso: readonly Permiso[] };

export type SeccionReporte = {
  clave: ClaveReporte;
  href: string;
  icono: LucideIcon;
  acceso: AccesoReporte;
  /** Con cuáles comparte pantalla: el menú enseña los grupos y, dentro, cada reporte es una pestaña. */
  grupo: GrupoReporte;
};

export const SECCIONES_REPORTES: readonly SeccionReporte[] = [
  { clave: "resumen", grupo: "resumen", href: "/reportes/resumen", icono: LayoutDashboard, acceso: { rolTotal: true } },
  { clave: "estudiantes", grupo: "estudiantes", href: "/reportes/estudiantes", icono: GraduationCap, acceso: { permiso: "expedientes.leer" } },
  // Conserva su URL: Contabilidad › Reportes enlaza aquí (`reportesConta`).
  { clave: "costos", grupo: "estudiantes", href: "/reportes/costo-por-estudiante", icono: Wallet, acceso: { permiso: "expedientes.costos.leer" } },
  { clave: "becas", grupo: "estudiantes", href: "/reportes/becas", icono: UserRoundPlus, acceso: { permiso: "expedientes.leer" } },
  { clave: "clasesServicios", grupo: "estudiantes", href: "/reportes/clases-y-servicios", icono: BookOpenCheck, acceso: { permiso: "expedientes.leer" } },
  // Guagua y pasaje: quien gestiona el transporte. El monto del pasaje es dinero de la Fundación.
  { clave: "transporte", grupo: "estudiantes", href: "/reportes/transporte", icono: Bus, acceso: { permiso: "transporte.gestionar" } },
  { clave: "academico", grupo: "clases", href: "/reportes/academico", icono: Library, acceso: { permiso: "academico.leer" } },
  { clave: "g360", grupo: "clases", href: "/reportes/global-effect-360", icono: ClipboardList, acceso: { permiso: "academico.leer" } },
  // Cada docente ve solo sus materias (lo filtra la consulta, `docenteDelReporte`); administración, todas.
  { clave: "materias", grupo: "clases", href: "/reportes/materias", icono: CalendarCheck, acceso: { permiso: "academico.leer" } },
  { clave: "patrocinadores", grupo: "fundacion", href: "/reportes/patrocinadores", icono: HandCoins, acceso: { permiso: "patrocinadores.leer" } },
  { clave: "habitudes", grupo: "fundacion", href: "/reportes/habitudes", icono: Sparkles, acceso: { algunPermiso: PERMISOS_SEGUIR_PROFESORES } },
  { clave: "operaciones", grupo: "equipo", href: "/reportes/operaciones", icono: FolderKanban, acceso: { permiso: "operaciones.leer" } },
  { clave: "solicitudes", grupo: "equipo", href: "/reportes/solicitudes", icono: Inbox, acceso: { permiso: "solicitudes.gestionar" } },
  { clave: "reuniones", grupo: "equipo", href: "/reportes/reuniones", icono: Video, acceso: { permiso: "reuniones.reportes" } },
  { clave: "equipo", grupo: "equipo", href: "/reportes/equipo", icono: UsersRound, acceso: { permiso: "usuarios.administrar" } },
  { clave: "inventario", grupo: "equipo", href: "/reportes/inventario", icono: Package, acceso: { permiso: "inventario.leer" } },
  { clave: "ia", grupo: "sistema", href: "/reportes/uso-de-ia", icono: Bot, acceso: { rolTotal: true } },
  { clave: "actividad", grupo: "sistema", href: "/reportes/registro-de-actividad", icono: Activity, acceso: { permiso: "reportes.actividad" } },
];

/** Los permisos que abren al menos una sección: la entrada «Reportes» del menú y `/reportes` exigen alguno. */
export const PERMISOS_DE_REPORTES: readonly Permiso[] = [
  ...new Set(SECCIONES_REPORTES.flatMap((s) => ("permiso" in s.acceso ? [s.acceso.permiso] : "algunPermiso" in s.acceso ? s.acceso.algunPermiso : []))),
];

export function puedeVerReporte(usuario: UsuarioConPermisos & { rol: Rol }, seccion: SeccionReporte): boolean {
  // Lo contable no lo abre el rol total: el developer no ve el costo por estudiante.
  if ("permiso" in seccion.acceso && esPermisoContable(seccion.acceso.permiso)) return usuarioTienePermiso(usuario, seccion.acceso.permiso);
  if (esRolTotal(usuario.rol)) return true;
  if ("rolTotal" in seccion.acceso) return false;
  if ("algunPermiso" in seccion.acceso) return usuarioTieneAlgunPermiso(usuario, seccion.acceso.algunPermiso);
  if (seccion.acceso.roles && !seccion.acceso.roles.includes(usuario.rol)) return false;
  // El estudiante trae `academico.leer` para lo suyo, no para los reportes.
  if (seccion.acceso.permiso === "academico.leer") return veLoAcademicoDeTodos(usuario);

  return usuarioTienePermiso(usuario, seccion.acceso.permiso);
}

export function reportesDeUsuario(usuario: UsuarioConPermisos & { rol: Rol }): SeccionReporte[] {
  return SECCIONES_REPORTES.filter((s) => puedeVerReporte(usuario, s));
}

export function puedeEntrarAReportes(usuario: UsuarioConPermisos & { rol: Rol }): boolean {
  return esRolTotal(usuario.rol) || reportesDeUsuario(usuario).length > 0;
}

export function seccionReporte(clave: ClaveReporte): SeccionReporte {
  return SECCIONES_REPORTES.find((s) => s.clave === clave)!;
}
