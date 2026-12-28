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
 * Las secciones de Reportes (ronda 4, R3): UN solo nivel de navegación, el menú lateral interno, como Ajustes.
 * Antes convivían botones en el encabezado, pestañas y segmentos, y «Académico» existía dos veces.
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

export type AccesoReporte = { rolTotal: true } | { permiso: Permiso; roles?: readonly Rol[] } | { algunPermiso: readonly Permiso[] };

export type SeccionReporte = {
  clave: ClaveReporte;
  href: string;
  icono: LucideIcon;
  acceso: AccesoReporte;
  /** Subsección: se pinta sangrada bajo su padre (Costo por estudiante bajo Estudiantes). */
  padre?: ClaveReporte;
};

export const SECCIONES_REPORTES: readonly SeccionReporte[] = [
  { clave: "resumen", href: "/reportes/resumen", icono: LayoutDashboard, acceso: { rolTotal: true } },
  { clave: "estudiantes", href: "/reportes/estudiantes", icono: GraduationCap, acceso: { permiso: "expedientes.leer" } },
  // Conserva su URL: Contabilidad › Reportes enlaza aquí (`reportesConta`).
  { clave: "costos", href: "/reportes/costo-por-estudiante", icono: Wallet, acceso: { permiso: "expedientes.costos.leer" }, padre: "estudiantes" },
  { clave: "becas", href: "/reportes/becas", icono: UserRoundPlus, acceso: { permiso: "expedientes.leer" }, padre: "estudiantes" },
  { clave: "clasesServicios", href: "/reportes/clases-y-servicios", icono: BookOpenCheck, acceso: { permiso: "expedientes.leer" }, padre: "estudiantes" },
  { clave: "academico", href: "/reportes/academico", icono: Library, acceso: { permiso: "academico.leer" } },
  { clave: "g360", href: "/reportes/global-effect-360", icono: ClipboardList, acceso: { permiso: "academico.leer" } },
  // Cada docente ve solo sus materias (lo filtra la consulta, `docenteDelReporte`); administración, todas.
  { clave: "materias", href: "/reportes/materias", icono: CalendarCheck, acceso: { permiso: "academico.leer" } },
  { clave: "patrocinadores", href: "/reportes/patrocinadores", icono: HandCoins, acceso: { permiso: "patrocinadores.leer" } },
  { clave: "operaciones", href: "/reportes/operaciones", icono: FolderKanban, acceso: { permiso: "operaciones.leer" } },
  { clave: "solicitudes", href: "/reportes/solicitudes", icono: Inbox, acceso: { permiso: "solicitudes.gestionar" } },
  { clave: "inventario", href: "/reportes/inventario", icono: Package, acceso: { permiso: "inventario.leer" } },
  { clave: "reuniones", href: "/reportes/reuniones", icono: Video, acceso: { permiso: "reuniones.reportes" } },
  // Guagua y pasaje: quien gestiona el transporte. El monto del pasaje es dinero de la Fundación.
  { clave: "transporte", href: "/reportes/transporte", icono: Bus, acceso: { permiso: "transporte.gestionar" } },
  { clave: "habitudes", href: "/reportes/habitudes", icono: Sparkles, acceso: { algunPermiso: PERMISOS_SEGUIR_PROFESORES } },
  { clave: "equipo", href: "/reportes/equipo", icono: UsersRound, acceso: { permiso: "usuarios.administrar" } },
  { clave: "ia", href: "/reportes/uso-de-ia", icono: Bot, acceso: { rolTotal: true } },
  { clave: "actividad", href: "/reportes/registro-de-actividad", icono: Activity, acceso: { permiso: "reportes.actividad" } },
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
