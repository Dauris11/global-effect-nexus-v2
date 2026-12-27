import { cache } from "react";

import { aciertos, palabrasDe, terminosDe } from "@/lib/busqueda";
import { conEtiquetas, tareasDe } from "@/lib/manual";
import type { GrupoManual, ParteManual, TareaManual } from "@/lib/manual/tipos";
import { itemsDeTodoElMenu } from "@/lib/nav";
import type { UsuarioConPermisos } from "@/lib/rbac";

/** Una tarea lista para mostrar: etiquetas puestas y sin nada que la persona no deba saber. */
export type TareaResuelta = {
  id: string;
  parte: ParteManual;
  grupo: GrupoManual;
  titulo: string;
  para: string;
  quien: string | null;
  ruta: string | null;
  /** Cómo se llama esa pantalla en el menú. */
  pantalla: string | null;
  pasos: string[];
  despues: string;
  errores: { pasa: string; hacer: string }[];
  captura: TareaManual["captura"] | null;
};

const mensajesDe = cache(async (idioma: "es" | "en") => (await import(`../../../messages/${idioma}.json`)).default as Record<string, unknown>);

/** El texto está en español; las etiquetas salen en el idioma en que la persona ve los botones. */
export async function manualDe(usuario: UsuarioConPermisos, idioma: "es" | "en"): Promise<TareaResuelta[]> {
  const mensajes = await mensajesDe(idioma);
  const t = (texto: string) => conEtiquetas(texto, mensajes, idioma);
  const nombres = new Map(itemsDeTodoElMenu(usuario.rol).map((i) => [i.href, i.etiqueta]));

  return tareasDe(usuario).map(({ tarea, ruta }) => {
    const etiqueta = ruta === "/configuracion/perfil" ? "profile" : ruta ? nombres.get(ruta) : undefined;

    return {
      id: tarea.id,
      parte: tarea.parte,
      grupo: tarea.grupo,
      titulo: tarea.titulo,
      para: tarea.para,
      quien: tarea.quien ?? null,
      ruta: ruta === "/login" ? null : ruta,
      pantalla: etiqueta ? t(`{nav.${etiqueta}}`) : null,
      pasos: tarea.pasos.map(t),
      despues: t(tarea.despues),
      errores: tarea.errores.map((e) => ({ pasa: t(e.pasa), hacer: t(e.hacer) })),
      captura: tarea.captura ?? null,
    };
  });
}

/** Las que mejor responden a una pregunta. El título pesa más: «cerrar el mes» también aparece en otras de paso. */
export function buscarTareas(tareas: readonly TareaResuelta[], consulta: string, maximo: number): TareaResuelta[] {
  const terminos = terminosDe(consulta);

  if (terminos.length === 0) return [];

  return tareas
    .map((t) => ({ t, puntos: aciertos(terminos, palabrasDe(t.titulo)) * 3 + aciertos(terminos, palabrasDe(`${t.titulo} ${t.para} ${t.pantalla ?? ""} ${t.pasos.join(" ")}`)) }))
    .filter((r) => r.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, maximo)
    .map((r) => r.t);
}
