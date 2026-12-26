import { MAXIMO_ENTREGA } from "@/lib/supabase/almacen";
import { revisarZip } from "@/lib/zip-seguro";

/**
 * Lo que se comprueba de un archivo que sube un estudiante, sea a una tarea o a una pregunta de examen. Una
 * sola regla para los dos: si cambiara solo en una, por la otra entraría lo que esta rechaza.
 *
 * Formatos que el servidor sabe guardar, con el tipo que debe traer el archivo. Lista CERRADA a propósito:
 * lo que la tarea permita se cruza con esta lista, nunca la amplía; un bucket donde se pueda subir cualquier
 * cosa es donde alguien sube un ejecutable.
 */
export const FORMATOS_ENTREGA: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // El ZIP no se fía del tipo del navegador (Windows lo manda vacío o `x-zip-compressed`): `revisarZip` mira
  // sus bytes y rechaza los que traen ejecutables.
  zip: "application/zip",
};
const TIPOS_ZIP_DEL_NAVEGADOR = new Set(["", "application/zip", "application/x-zip-compressed", "application/octet-stream", "multipart/x-zip"]);

export type ArchivoRevisado =
  | { ok: true; extension: string; tipo: string; nombre: string; tamanoMb: number }
  | { ok: false; motivo: "formato_no_admitido" | "zip_ejecutable" | "muy_grande" };

export async function revisarArchivoEntrega(
  archivo: File,
  formatosPermitidos: readonly string[],
  limiteMb: number,
): Promise<ArchivoRevisado> {
  const extension = archivo.name.split(".").pop()?.toLowerCase() ?? "";
  const permitidos = formatosPermitidos.map((f) => f.toLowerCase().trim()).filter((f) => Object.hasOwn(FORMATOS_ENTREGA, f));

  if (!Object.hasOwn(FORMATOS_ENTREGA, extension) || !permitidos.includes(extension)) {
    return { ok: false, motivo: "formato_no_admitido" };
  }
  // El tipo declarado por el navegador también tiene que cuadrar con la extensión.
  if (extension === "zip") {
    if (!TIPOS_ZIP_DEL_NAVEGADOR.has(archivo.type)) return { ok: false, motivo: "formato_no_admitido" };
    const revision = await revisarZip(archivo);

    if (!revision.ok) return { ok: false, motivo: revision.motivo === "ejecutable" ? "zip_ejecutable" : "formato_no_admitido" };
  } else if (archivo.type && archivo.type !== FORMATOS_ENTREGA[extension]) {
    return { ok: false, motivo: "formato_no_admitido" };
  }

  if (archivo.size > Math.min(limiteMb * 1024 * 1024, MAXIMO_ENTREGA)) return { ok: false, motivo: "muy_grande" };

  return {
    ok: true,
    extension: extension === "jpeg" ? "jpg" : extension,
    tipo: FORMATOS_ENTREGA[extension],
    nombre: archivo.name.slice(0, 200),
    tamanoMb: Math.round((archivo.size / (1024 * 1024)) * 100) / 100,
  };
}

/**
 * Un estudiante ve una tarea solo si está inscrito en su clase (carrera o 360, y en 360 del período de la
 * tarea). Espera `a` = asignacion y el id del estudiante en `$2`. Constante para que la entrega y el examen
 * apliquen la misma regla.
 */
export const INSCRITO_EN_ASIGNACION = `(
  EXISTS (SELECT 1 FROM public.inscripcion i
           WHERE i.materia_id = a.materia_id
             AND i.estudiante_id = $2 AND i.estado = 'activa')
  OR EXISTS (SELECT 1 FROM public.inscripcion_360 t
              WHERE t.materia_id = a.materia_360_id
                AND t.estudiante_id = $2
                AND t.estado IN ('prematriculada', 'cursando')
                -- La tarea es del período de ESTA inscripción (nula = anterior a la 0069).
                AND (a.periodo_id IS NULL OR a.periodo_id = t.periodo_id))
)`;

/**
 * Un examen sin publicar (el docente aún arma sus preguntas) no existe para el estudiante: sin esto lo veía en
 * sus tareas con el formulario de subir un archivo. Publicar ES guardar su `examen_config`. Los exámenes de
 * antes de la 0188 no la tienen, pero sí entregas: esos se siguen viendo. Espera `a` = asignacion.
 */
export const EXAMEN_PUBLICADO = `(
  a.tipo <> 'examen'
  OR EXISTS (SELECT 1 FROM public.examen_config xc WHERE xc.asignacion_id = a.id)
  OR EXISTS (SELECT 1 FROM public.entrega_estudiante xe WHERE xe.asignacion_id = a.id)
)`;

/**
 * Como `INSCRITO_EN_ASIGNACION`, pero también con la nota final ya cerrada (`aprobada`/`reprobada`): para
 * CONSULTAR una tarea o un examen de una clase terminada. Nunca para entregar.
 */
export const VISIBLE_EN_ASIGNACION = `(
  EXISTS (SELECT 1 FROM public.inscripcion i
           WHERE i.materia_id = a.materia_id
             AND i.estudiante_id = $2 AND i.estado IN ('activa', 'aprobada', 'reprobada'))
  OR EXISTS (SELECT 1 FROM public.inscripcion_360 t
              WHERE t.materia_id = a.materia_360_id
                AND t.estudiante_id = $2
                AND t.estado IN ('prematriculada', 'cursando', 'aprobada', 'reprobada')
                AND (a.periodo_id IS NULL OR a.periodo_id = t.periodo_id))
)`;
