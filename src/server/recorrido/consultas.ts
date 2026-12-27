import { getTranslations } from "next-intl/server";

import type { UsuarioSesion } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { avisoDe, clavesDe, pasosDe, type EstadoRecorrido, type TipoRecorrido } from "@/lib/recorrido";
import type { UsuarioConPermisos } from "@/lib/rbac";
import { ventanaVigente } from "@/server/global360/consultas";

/** Un paso con sus textos puestos: al navegador solo llega lo de esta persona. */
export type PasoListo = {
  id: string;
  /** El módulo, sin decir qué parte es: Ayuda junta sus partes. */
  modulo: string;
  titulo: string;
  objetivo: string | null;
  enlace: string | null;
  pantallas: { nombre: string | null; acciones: string[] }[];
  /** Lo que se marca como visto al pasar de aquí. */
  claves: string[];
};

export type AvisoRecorrido = { tipo: TipoRecorrido; cuantas: number };

/** Con el rol o la persona de otro se puede mirar el recorrido, pero ni avisa ni deja nada escrito en esa cuenta. */
export const esCuentaPropia = (u: Pick<UsuarioSesion, "rol" | "rolReal" | "suplantando">): boolean => u.rol === u.rolReal && !u.suplantando;

/** La prematrícula del estudiante solo está en su menú mientras la ventana está abierta (igual que en el layout). */
export async function rutasOcultasDe(usuario: UsuarioConPermisos): Promise<Set<string>> {
  if (usuario.rol !== "estudiante") return new Set();

  return new Set((await ventanaVigente())?.abierta ? [] : ["/portal/estudiante/prematricula"]);
}

export async function estadoRecorrido(usuarioId: string): Promise<EstadoRecorrido> {
  const fila = await consultarUna<{ recorrido: EstadoRecorrido | null }>("SELECT metadata -> 'recorrido' AS recorrido FROM usuario WHERE id = $1", [usuarioId]);

  return fila?.recorrido ?? {};
}

export async function avisoRecorrido(usuario: UsuarioSesion): Promise<AvisoRecorrido | null> {
  if (!esCuentaPropia(usuario)) return null;
  const [estado, ocultas] = await Promise.all([estadoRecorrido(usuario.id), rutasOcultasDe(usuario)]);
  const cuantas = clavesDe(pasosDe(usuario, { ocultas, vistas: new Set(estado.vistas) })).length;
  const tipo = avisoDe(estado, cuantas, claveDia());

  return tipo && { tipo, cuantas };
}

export async function recorridoListo(usuario: UsuarioConPermisos, idioma: "es" | "en", vistas?: ReadonlySet<string>): Promise<PasoListo[]> {
  const [t, tNav, ocultas] = await Promise.all([
    getTranslations({ locale: idioma, namespace: "recorrido" }),
    getTranslations({ locale: idioma, namespace: "nav" }),
    rutasOcultasDe(usuario),
  ]);

  return pasosDe(usuario, { ocultas, vistas }).map((p) => {
    const titulo = p.etiqueta ? tNav(p.etiqueta as never) : t(p.objetivo === "elly" ? "elly" : "cuenta");

    return {
      id: p.id,
      modulo: titulo,
      titulo: p.partes > 1 ? t("parte", { titulo, n: p.parte, total: p.partes }) : titulo,
      objetivo: p.objetivo,
      enlace: p.enlace,
      pantallas: p.pantallas.map((x) => ({ nombre: x.etiqueta && tNav(x.etiqueta as never), acciones: x.acciones.map((a) => t(`accion.${a}` as never)) })),
      claves: p.pantallas.flatMap((x) => x.acciones),
    };
  });
}
