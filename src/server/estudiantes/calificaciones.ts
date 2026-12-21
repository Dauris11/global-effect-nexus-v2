import { consultar } from "@/lib/db";
import { calcularNotaFinal } from "@/lib/nota-final";
import { asignacionesDelEstudiante, type AsignacionDelEstudiante } from "@/server/estudiantes/aula";
import { clasesDelEstudiante, type ClaseDelEstudiante } from "@/server/estudiantes/clases";

/**
 * Las materias que el estudiante cursa AHORA, cada una con la nota de cada tarea,
 * la suma de lo obtenido y la nota final.
 *
 * Las tareas se atan a su clase por `origen + clase_id` y no por el nombre: dos
 * materias con el mismo nombre (una de la carrera y una de 360, o la misma de 360
 * en dos tandas) mezclaban sus notas cuando se comparaba el texto.
 *
 * La nota final es la que el docente ya puso, si la puso; si no, la PROPUESTA con
 * `calcularNotaFinal`, la misma cuenta que ve el profesor al calificar. Así el
 * estudiante no ve un número distinto del que va a decidir su nota.
 */

export type TareaConNota = Pick<
  AsignacionDelEstudiante,
  "id" | "titulo" | "tipo" | "fecha_vencimiento" | "estado_entrega" | "calificacion" | "vencida"
> & { puntaje_maximo: number; peso: number };

export type MateriaEnCurso = {
  clase: ClaseDelEstudiante;
  tareas: TareaConNota[];
  /** Suma de las notas obtenidas y de los máximos de esas mismas tareas. */
  suma: number;
  sumaMaxima: number;
  calificadas: number;
  /** Nota puesta por el docente (360) o cerrada en la inscripción (carrera). */
  notaDocente: number | null;
  propuesta: number | null;
};

export async function materiasEnCursoConTareas(estudianteId: string | null): Promise<MateriaEnCurso[]> {
  if (!estudianteId) return [];

  const [clases, asignaciones, notas] = await Promise.all([
    clasesDelEstudiante(estudianteId),
    asignacionesDelEstudiante(estudianteId),
    consultar<{ origen: string; materia_id: string; periodo_id: string; nota: number | null }>(
      `SELECT 'g360' AS origen, materia_id::text, periodo_id::text, nota::float8 AS nota
         FROM inscripcion_360
        WHERE estudiante_id = $1 AND estado IN ('cursando', 'prematriculada')
       UNION ALL
       SELECT 'universidad', materia_id::text, periodo_id::text, nota_final::float8
         FROM inscripcion
        WHERE estudiante_id = $1 AND estado = 'activa'`,
      [estudianteId],
    ),
  ]);

  // «En curso»: las cerradas ya tienen su nota en el récord.
  return clases.filter((clase) => !clase.cerrada).map((clase) => {
    const tareas: TareaConNota[] = asignaciones
      .filter((a) => a.origen === clase.origen && a.clase_id === clase.id && (a.tipo === "tarea" || a.tipo === "examen"))
      .map((a) => ({
        id: a.id,
        titulo: a.titulo,
        tipo: a.tipo,
        fecha_vencimiento: a.fecha_vencimiento,
        estado_entrega: a.estado_entrega,
        calificacion: a.calificacion,
        vencida: a.vencida,
        puntaje_maximo: a.puntaje_maximo ?? 100,
        peso: a.peso ?? 1,
      }));
    const calificadas = tareas.filter((t) => t.calificacion !== null);
    const notaDocente =
      notas.find((n) => n.origen === clase.origen && n.materia_id === clase.id && n.periodo_id === clase.periodo_id)?.nota ?? null;

    return {
      clase,
      tareas,
      suma: calificadas.reduce((s, t) => s + (t.calificacion ?? 0), 0),
      sumaMaxima: calificadas.reduce((s, t) => s + t.puntaje_maximo, 0),
      calificadas: calificadas.length,
      notaDocente,
      propuesta: calcularNotaFinal(
        tareas.map((t) => ({
          tipo: t.tipo,
          peso: t.peso,
          puntajeMaximo: t.puntaje_maximo,
          calificacion: t.calificacion,
          vence: t.fecha_vencimiento,
          entregada: t.estado_entrega === "entregado" || t.estado_entrega === "tarde" || t.estado_entrega === "calificado",
        })),
      ).propuesta,
    };
  });
}
