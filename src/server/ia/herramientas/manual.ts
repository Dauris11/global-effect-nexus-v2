import { aciertos, palabrasDe, terminosDe } from "@/lib/busqueda";
import { buscarTareas, manualDe } from "@/server/manual/consultas";
import { recorridoListo } from "@/server/recorrido/consultas";

import type { Herramienta } from "./tipos";
import { frase, texto } from "./util";

/** El manual, para que Elly explique los pasos reales y no los que supone. Lo que la persona no puede hacer, no sale. */
export const HERRAMIENTAS_MANUAL: readonly Herramienta[] = [
  {
    nombre: "como_se_hace",
    descripcion:
      "Pasos exactos para hacer algo en el portal o en la app, sacados del manual de usuario. Úsala SIEMPRE que pregunten " +
      "cómo se hace algo, dónde está un botón o por qué sale un error, antes de responder. Responde con esos pasos y los " +
      "nombres de los botones tal cual, y da el enlace de la pantalla. Si no hay resultado, dilo y no inventes pasos.",
    esquema: {
      type: "object",
      properties: { consulta: { type: "string", description: "Qué quiere hacer la persona, en español y en pocas palabras: «cerrar el mes»." } },
      required: ["consulta"],
    },
    nivel: "automatica",
    resumir: (a, i) => frase(`Buscar en el manual: ${texto(a.consulta, 80)}`, `Search the manual: ${texto(a.consulta, 80)}`, i),
    async ejecutar(usuario, argumentos) {
      const idioma = (usuario as { idioma?: "es" | "en" }).idioma ?? "es";
      const consulta = texto(argumentos.consulta, 200);
      const [manual, pasos] = await Promise.all([manualDe(usuario, idioma), recorridoListo(usuario, idioma)]);
      const halladas = buscarTareas(manual, consulta, 3);
      // El manual paso a paso solo cubre lo común y contabilidad: para el resto, dónde se hace según el recorrido guiado.
      const terminos = terminosDe(consulta);
      const donde = pasos
        .flatMap((p) => p.pantallas.flatMap((x) => x.acciones.map((a) => ({ p, sitio: [p.titulo, x.nombre].filter(Boolean).join(" › "), a }))))
        .map((x) => ({ ...x, puntos: aciertos(terminos, palabrasDe(`${x.sitio} ${x.a}`)) }))
        .filter((x) => x.puntos > 0)
        .sort((a, b) => b.puntos - a.puntos)
        .slice(0, 4)
        .map((x) => `- ${x.sitio}: ${x.a}`);
      const sitios = donde.length > 0 ? `## Dónde se hace en su menú (sin pasos detallados: no los inventes)\n${donde.join("\n")}` : "";

      if (halladas.length === 0 && sitios) return { ok: true, texto: sitios };
      if (halladas.length === 0) return { ok: true, texto: "El manual no tiene esa tarea para esta cuenta. No inventes los pasos." };

      return {
        ok: true,
        texto: [...halladas
          .map((t) =>
            [
              `## ${t.titulo}`,
              t.para,
              t.ruta && `Pantalla: ${t.pantalla ?? ""} ${t.ruta}`,
              t.quien && `Quién puede: ${t.quien}`,
              ...t.pasos.map((p, i) => `${i + 1}. ${p}`),
              `Después: ${t.despues}`,
              ...t.errores.map((e) => `Si pasa «${e.pasa}»: ${e.hacer}`),
              `Manual: /ayuda#${t.id}`,
            ]
              .filter(Boolean)
              .join("\n"),
          ), sitios]
          .filter(Boolean)
          .join("\n\n"),
      };
    },
  },
];
