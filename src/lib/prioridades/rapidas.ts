import { accesoDeHref } from "@/lib/nav";
import { esRolTotal, usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";
import {
  BarChart3,
  BookOpen,
  Bus,
  Calculator,
  Camera,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  FolderPlus,
  GraduationCap,
  HandCoins,
  Library,
  ListTodo,
  Mail,
  Upload,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "@/components/ui/icon";

import type { Rol } from "@/lib/rbac";

/** Un acceso de «Crear rápido»: `clave` es la etiqueta en `priorities.quick.<clave>`. */
export type AccesoRapido = { clave: string; href: string; icono: LucideIcon };

const NUEVA_SOLICITUD: AccesoRapido = { clave: "newRequest", href: "/solicitudes?nuevo=1", icono: ClipboardList };

/** Tres accesos por rol (los de la maqueta). Cada ruta la protege su propia pantalla. */
const ACCESOS_RAPIDOS: Record<Rol, readonly AccesoRapido[]> = {
  developer: [
    // «Nueva solicitud» ya es el botón primario de la cabecera: aquí van otras tres acciones.
    { clave: "newProject", href: "/proyectos/tablero?accion=nuevo", icono: FolderPlus },
    { clave: "newTask", href: "/proyectos/mis-tareas", icono: ListTodo },
    { clave: "viewReports", href: "/reportes", icono: BarChart3 },
  ],
  owner: [
    // «Nueva solicitud» ya es el botón primario de la cabecera: aquí van otras tres acciones.
    { clave: "newProject", href: "/proyectos/tablero?accion=nuevo", icono: FolderPlus },
    { clave: "newTask", href: "/proyectos/mis-tareas", icono: ListTodo },
    { clave: "viewReports", href: "/reportes", icono: BarChart3 },
  ],
  admin: [
    { clave: "newFile", href: "/estudiantes/expedientes?accion=nuevo", icono: FilePlus2 },
    { clave: "uploadGrades", href: "/academico/calificaciones", icono: Upload },
    { clave: "sponsorLetter", href: "/patrocinadores/cartas", icono: Mail },
  ],
  contabilidad: [
    { clave: "manualEntry", href: "/contabilidad/asientos/nuevo", icono: Calculator },
    { clave: "cashCount", href: "/contabilidad/cajas", icono: Wallet },
  ],
  docente: [
    { clave: "createTask", href: "/portal/profesor/clases", icono: ClipboardCheck },
    { clave: "uploadMaterial", href: "/portal/profesor/clases", icono: Upload },
    { clave: "toGrade", href: "/portal/profesor/por-calificar", icono: GraduationCap },
  ],
  estudiante: [
    { clave: "requestCertificate", href: "/portal/estudiante/solicitudes", icono: HandCoins },
    { clave: "myTasks", href: "/portal/estudiante/tareas", icono: ListTodo },
    { clave: "myClasses", href: "/portal/estudiante/clases", icono: BookOpen },
  ],
  habitudes: [
    { clave: "resources", href: "/habitudes/materiales", icono: Library },
    { clave: "nominate", href: "/habitudes/visitas/reclutamiento", icono: UserPlus },
    { clave: "logVisit", href: "/habitudes/visitas/registrar", icono: Camera },
  ],
  dir_habitudes: [
    { clave: "resources", href: "/habitudes/materiales", icono: Library },
    { clave: "nominate", href: "/habitudes/visitas/reclutamiento", icono: UserPlus },
    { clave: "viewReports", href: "/habitudes/reportes", icono: BarChart3 },
  ],
  chofer: [
    { clave: "myTrip", href: "/portal/chofer", icono: Bus },
  ],
};

/** Los de quien tiene una función que no es de su rol. */
const POR_FUNCION: readonly AccesoRapido[] = [
  { clave: "sponsorLetter", href: "/patrocinadores/cartas", icono: Mail },
  { clave: "logVisit", href: "/habitudes/visitas/registrar", icono: Camera },
  { clave: "toGrade", href: "/portal/profesor/por-calificar", icono: GraduationCap },
];

/** Los accesos que esta persona puede abrir: a su rol se le puede haber quitado algo, o dado una función más. */
export function accesosDe(usuario: UsuarioConPermisos & { rol: Rol }): AccesoRapido[] {
  const puede = (a: AccesoRapido, siNoSeSabe: boolean) => {
    const acceso = accesoDeHref(a.href.split("?")[0]);

    if (!acceso) return siNoSeSabe;
    if (acceso.universal) return true;

    return acceso.permiso ? usuarioTienePermiso(usuario, acceso.permiso) : (acceso.algunPermiso ?? []).some((p) => usuarioTienePermiso(usuario, p));
  };
  const suyos = ACCESOS_RAPIDOS[usuario.rol].filter((a) => puede(a, true));
  // Dirección y administración ya llegan a todo desde su menú.
  const extra = esRolTotal(usuario.rol) || usuario.rol === "admin" ? [] : POR_FUNCION.filter((a) => puede(a, false) && !suyos.some((s) => s.href === a.href));

  return [...suyos, ...extra];
}

/** El botón primario de la cabecera: un menú «Nueva solicitud ▾» / «Registrar ▾», o un solo enlace. */
export type BotonPrimario =
  | { tipo: "menu"; etiqueta: "newRequest" | "register"; opciones: readonly AccesoRapido[] }
  | { tipo: "enlace"; etiqueta: "publishTask"; href: string };

export function botonPrimarioDe(rol: Rol): BotonPrimario | null {
  if (rol === "admin" || esRolTotal(rol)) {
    return {
      tipo: "menu",
      etiqueta: "newRequest",
      opciones: [NUEVA_SOLICITUD, { clave: "newFile", href: "/estudiantes/expedientes?accion=nuevo", icono: FilePlus2 }],
    };
  }
  if (rol === "contabilidad") {
    return {
      tipo: "menu",
      etiqueta: "register",
      opciones: [
        { clave: "manualEntry", href: "/contabilidad/asientos/nuevo", icono: Calculator },
        { clave: "cashCount", href: "/contabilidad/cajas", icono: Wallet },
      ],
    };
  }
  return null;
}
