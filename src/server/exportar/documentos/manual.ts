import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { GRUPOS_MANUAL, PARTES_MANUAL } from "@/lib/manual/tipos";
import type { UsuarioConPermisos } from "@/lib/rbac";
import { manualDe, type TareaResuelta } from "@/server/manual/consultas";
import es from "../../../../messages/es.json";

import type { Bloque, Documento } from "../documento";

/** Alto aproximado de una tarea en el PDF, para que no se parta entre dos hojas. Cabe siempre en una (≈ 640 pt). */
function altoDe(t: TareaResuelta): number {
  const lineas = [t.para, t.quien ?? "", t.despues, ...t.pasos, ...t.errores.flatMap((e) => [e.pasa, e.hacer])].reduce((n, x) => n + Math.ceil(x.length / 95), 0);

  return Math.min(640, 90 + lineas * 16 + t.errores.length * 14 + (t.captura ? (t.captura.alto / t.captura.ancho) * 400 + 30 : 0));
}

/** El manual de una parte, solo con las tareas que puede hacer quien lo pide. */
export async function documentoManual(parte: string | null, usuario: UsuarioConPermisos & { idioma?: "es" | "en" }): Promise<Documento | null> {
  const clave = PARTES_MANUAL.find((p) => p === parte);

  if (!clave) return null;

  const tareas = (await manualDe(usuario, usuario.idioma ?? "es")).filter((t) => t.parte === clave);

  if (tareas.length === 0) return null;

  const grupos = GRUPOS_MANUAL.map((g) => ({ nombre: es.ayuda.grupo[g], tareas: tareas.filter((t) => t.grupo === g) })).filter((g) => g.tareas.length > 0);
  const bloques: Bloque[] = [
    { tipo: "parrafo", texto: "Cada tarea dice para qué sirve, los pasos, qué pasa después y qué hacer si algo falla. Lo que va entre «comillas» es el nombre exacto del botón o del campo. Este manual trae solo lo que tu cuenta puede hacer." },
    { tipo: "tabla", columnas: ["Tema", "Tareas"], anchos: [1, 3], filas: grupos.map((g) => [g.nombre, g.tareas.map((t) => t.titulo).join(" · ")]) },
  ];

  for (const g of grupos) {
    for (const t of g.tareas) {
      bloques.push({ tipo: "seccion", titulo: t.titulo, reserva: altoDe(t) }, { tipo: "parrafo", texto: t.para });

      const datos: [string, string][] = [];

      if (t.pantalla) datos.push(["Pantalla", t.pantalla]);
      if (t.quien) datos.push(["Quién puede", t.quien]);
      if (datos.length > 0) bloques.push({ tipo: "datos", filas: datos });
      bloques.push({ tipo: "pasos", items: t.pasos });

      if (t.captura) {
        const imagen = await readFile(join(process.cwd(), "public", "manual", t.captura.archivo)).catch(() => null);

        if (imagen) bloques.push({ tipo: "imagen", datos: imagen, ancho: t.captura.ancho, alto: t.captura.alto, texto: t.captura.texto });
      }
      bloques.push({ tipo: "datos", filas: [["Qué pasa después", `${t.despues}\n`]] });
      bloques.push({ tipo: "tabla", columnas: ["Si pasa esto", "Haz esto"], anchos: [1, 1], filas: t.errores.map((e) => [e.pasa, e.hacer]) });
    }
  }

  return { titulo: es.ayuda.manual[clave], subtitulo: "Portal GlobalEffect", bloques, nombreArchivo: `manual-${clave}` };
}
