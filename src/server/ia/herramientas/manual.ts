import { buscarTareas, manualDe } from "@/server/manual/consultas";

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
      const halladas = buscarTareas(await manualDe(usuario, idioma), texto(argumentos.consulta, 200), 3);

      if (halladas.length === 0) return { ok: true, texto: "El manual no tiene esa tarea para esta cuenta. No inventes los pasos." };

      return {
        ok: true,
        texto: halladas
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
          )
          .join("\n\n"),
      };
    },
  },
];
