import { accesoDeHref, itemsDeArea, itemsDeTodoElMenu, menuDe } from "@/lib/nav";
import { modulosVisibles } from "@/lib/nav-modulos";
import { permisosEfectivos, ROLES, type Permiso, type UsuarioConPermisos } from "@/lib/rbac";
import { ACCIONES_POR_PANTALLA } from "@/lib/recorrido-acciones";

/**
 * El recorrido guiado: los módulos que ESTA persona tiene en su menú, en su orden, y lo que puede hacer en cada uno.
 * No hay un recorrido escrito por rol: sale de los mismos permisos que dibujan el menú, así que nunca enseña un módulo
 * sin acceso y un permiso nuevo aparece solo.
 */

/** Más de esto en una tarjeta no se lee: Contabilidad del dueño tiene veinte pantallas y se reparte en varios pasos. */
export const MAXIMO_POR_PASO = 8;

export type PantallaPaso = { href: string; /** Clave dentro de `nav`; `null` si no hace falta decir la pestaña. */ etiqueta: string | null; acciones: string[] };

export type PasoRecorrido = {
  id: string;
  /** Clave dentro de `nav`, o `null` en los pasos que no son del menú (`elly`, `cuenta`). */
  etiqueta: string | null;
  /** Lo que se enmarca: el `data-recorrido` del enlace del menú, de Elly o de la cuenta. `null`: no está en su menú. */
  objetivo: string | null;
  /** Pantalla que se ofrece abrir cuando no está en el menú. */
  enlace: string | null;
  parte: number;
  partes: number;
  pantallas: PantallaPaso[];
};

/** Lo que la cuenta recuerda, en `usuario.metadata.recorrido`. */
export type EstadoRecorrido = { vistas?: string[]; fin?: boolean; aplazado?: string; veces?: number };

export type TipoRecorrido = "primera" | "seguir" | "nuevo";

const etiquetaDe = (href: string): string | null => ROLES.flatMap(itemsDeTodoElMenu).find((i) => i.href === href)?.etiqueta ?? null;

/** En trozos, sin partir una pantalla en dos. */
function repartir(pantallas: PantallaPaso[]): PantallaPaso[][] {
  const trozos: PantallaPaso[][] = [];
  let cuantas = 0;

  for (const p of pantallas) {
    if (trozos.length === 0 || cuantas + p.acciones.length > MAXIMO_POR_PASO) {
      trozos.push([]);
      cuantas = 0;
    }
    trozos.at(-1)!.push(p);
    cuantas += p.acciones.length;
  }

  return trozos;
}

/** `vistas`: lo que ya conoce y no hay que repetir. Sin ella sale el recorrido completo. */
export function pasosDe(usuario: UsuarioConPermisos, { ocultas, vistas }: { ocultas?: ReadonlySet<string>; vistas?: ReadonlySet<string> } = {}): PasoRecorrido[] {
  const permisos = new Set(permisosEfectivos(usuario));
  const puede = (p: Permiso) => permisos.has(p);
  const modulos = modulosVisibles(usuario.rol, { acceso: accesoDeHref, puede, ocultas });

  const accionesDe = (href: string, vale: (necesarios: readonly Permiso[] | null) => boolean = (n) => !n || n.some(puede)) =>
    Object.entries(ACCIONES_POR_PANTALLA[href] ?? {})
      .filter(([clave, acceso]) => !vistas?.has(clave) && vale(acceso === "*" ? null : typeof acceso === "string" ? [acceso] : acceso))
      .map(([clave]) => clave);

  const paso = (id: string, etiqueta: string | null, objetivo: string | null, enlace: string | null, pantallas: PantallaPaso[]): PasoRecorrido[] => {
    const trozos = repartir(pantallas.filter((p) => p.acciones.length > 0));

    return trozos.map((trozo, i) => ({ id: `${id}-${i}`, etiqueta, objetivo, enlace, parte: i + 1, partes: trozos.length, pantallas: trozo }));
  };

  const enMenu = new Set(modulos.flatMap((m) => m.pestanasVisibles.map((p) => p.href)));
  // Pantallas sin sitio en el lateral, que se ofrecen con «Abrir pantalla»: las que el rol tiene en su buscador (el
  // inventario de Contabilidad, las rendiciones de quien da clases) y las que abre un permiso dado a título personal. Lo
  // demás no se anuncia. Quien coordina llega a todo desde sus módulos: repetirlo suelto solo alarga el recorrido.
  const enBuscador = new Set(modulos.some((m) => m.id === "academico") ? [] : menuDe(usuario.rol, permisos).flatMap(itemsDeArea).map((i) => i.href));
  const personales = new Set((usuario.excepciones ?? []).filter((e) => e.concedido && puede(e.permiso)).map((e) => e.permiso));
  const sueltas = Object.keys(ACCIONES_POR_PANTALLA).filter((href) => {
    const a = accesoDeHref(href);

    // El estudiante tiene sus propias pantallas: las abiertas a «todos» son las del personal.
    return !enMenu.has(href) && !ocultas?.has(href) && a && (a.universal ? usuario.rol !== "estudiante" : a.permiso ? puede(a.permiso) : a.algunPermiso?.some(puede));
  });

  return [
    ...modulos.flatMap((m) =>
      paso(m.id, `m.${m.etiqueta}`, m.href, null, m.pestanasVisibles.map((p) => ({ href: p.href, etiqueta: m.pestanasVisibles.length > 1 ? `tab.${p.etiqueta}` : null, acciones: accionesDe(p.href) }))),
    ),
    ...sueltas.flatMap((href) => paso(href, etiquetaDe(href), null, href, [{ href, etiqueta: null, acciones: enBuscador.has(href) ? accionesDe(href) : accionesDe(href, (n) => Boolean(n?.some((p) => personales.has(p)))) }])),
    ...paso("elly", null, "elly", null, [{ href: "elly", etiqueta: null, acciones: accionesDe("elly") }]),
    ...paso("cuenta", null, "cuenta", null, [{ href: "cuenta", etiqueta: null, acciones: accionesDe("cuenta") }]),
  ];
}

export const clavesDe = (pasos: readonly PasoRecorrido[]): string[] => pasos.flatMap((p) => p.pantallas.flatMap((x) => x.acciones));

/** Qué aviso toca, o ninguno. `hoy` en hora de RD: «Ahora no» vale por ese día. */
export function avisoDe(estado: EstadoRecorrido, pendientes: number, hoy: string): TipoRecorrido | null {
  if (pendientes === 0 || estado.aplazado === hoy) return null;
  if (estado.fin) return "nuevo";

  return estado.vistas?.length ? "seguir" : "primera";
}
