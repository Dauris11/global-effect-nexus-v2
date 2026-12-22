import {
  ROLES,
  usuarioTienePermiso,
  type Permiso,
  type Rol,
  type UsuarioConPermisos, esRolTotal } from "@/lib/rbac";

/**
 * Las pantallas de configuración, en el orden de la barra de iconos.
 *
 * Vive en `lib` y no en la página porque la usan dos sitios —la barra, que es
 * cliente, y el layout que la filtra en el servidor— y una lista repetida
 * acaba con una entrada de más en uno de los dos.
 *
 * `soloMaestro`: además del permiso, solo `owner`. Son las pantallas que
 * enseñan lo que hacen las demás cuentas, incluida la de quien coordina.
 */
export const AJUSTES = [
  { clave: "general", href: "/configuracion", permiso: "usuarios.administrar", roles: ["admin", "owner", "developer"] },
  { clave: "staff", href: "/configuracion/usuarios", permiso: "usuarios.administrar" },
  { clave: "permissions", href: "/configuracion/permisos", permiso: "usuarios.administrar", soloMaestro: true },
  { clave: "parameters", href: "/configuracion/parametros", permiso: "usuarios.administrar", roles: ["admin", "owner", "developer"] },
  { clave: "landing", href: "/configuracion/anuncios", permiso: "landing.administrar" },
  {
    clave: "ia",
    href: "/configuracion/ia",
    permiso: "tecnico.ia",
    algunPermiso: ["ia.administrar", "ia.conocimiento", "contabilidad.configurar", "tecnico.conocimiento"],
    roles: ["owner", "developer"],
  },
  { clave: "accountingSettings", href: "/configuracion/contabilidad", permiso: "contabilidad.leer" },
  { clave: "services", href: "/configuracion/servicios", permiso: "servicios.leer" },
  { clave: "activity", href: "/configuracion/actividad", permiso: "tecnico.actividad" },
  { clave: "audit", href: "/configuracion/auditoria", permiso: "tecnico.auditoria" },
  { clave: "dev", href: "/configuracion/herramientas-tecnicas", permiso: "tecnico.dev_panel" },
  { clave: "profile", href: "/configuracion/perfil", permiso: "usuarios.administrar", roles: ROLES },
  { clave: "appearance", href: "/configuracion/apariencia", permiso: "usuarios.administrar", roles: ROLES },
] as const satisfies readonly {
  clave: string;
  href: string;
  permiso: Permiso;
  algunPermiso?: readonly Permiso[];
  soloMaestro?: boolean;
  /** Lo ven estos roles aunque no tengan el permiso. */
  roles?: readonly Rol[];
}[];

export type ClaveAjuste = (typeof AJUSTES)[number]["clave"];

export function ajustesDeUsuario(usuario: UsuarioConPermisos) {
  const rol = usuario.rol;
  return AJUSTES.filter((ajuste) => {
    const roles: readonly Rol[] | undefined = "roles" in ajuste ? ajuste.roles : undefined;
    const maestro = "soloMaestro" in ajuste && ajuste.soloMaestro;
    const extras: readonly Permiso[] | undefined = "algunPermiso" in ajuste ? ajuste.algunPermiso : undefined;

    if (maestro && !esRolTotal(rol)) return false;
    return (
      roles?.includes(rol) ||
      usuarioTienePermiso(usuario, ajuste.permiso) ||
      Boolean(extras?.some((p) => usuarioTienePermiso(usuario, p)))
    );
  });
}
