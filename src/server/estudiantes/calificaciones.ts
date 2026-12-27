import { consultar } from "@/lib/db";
import { calcularNotaFinal } from "@/lib/nota-final";
import { asignacionesDelEstudiante, esDelPeriodo, type AsignacionDelEstudiante } from "@/server/estudiantes/aula";
import { clasesDelEstudiante, type ClaseDelEstudiante } from "@/server/estudiantes/clases";

/**
 * Las materias del estudiante (en curso e histórico por cuatrimestre), cada una
 * con la nota de cada tarea/examen, la suma de lo obtenido y la nota final.
 *
 * Las tareas se atan a su clase por `origen + clase_id` y no por el nombre: dos
 * materias con el mismo nombre (una de la carrera y una de 360, o la misma de 360
 * en dos tandas) mezclaban sus notas cuando se comparaba el texto. Y por su
 * período, porque quien repite una materia de 360 tiene la misma clase dos veces.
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

export type CuatrimestreConMaterias = {
  periodoId: string;
  nombre: string;
  estado: string;
  fechaInicio: string;
  clasesRequeridas: number;
  noSeDara: boolean;
  materias: MateriaEnCurso[];
};

function armarMaterias(
  clases: readonly ClaseDelEstudiante[],
  asignaciones: readonly AsignacionDelEstudiante[],
  notas: readonly { origen: string; materia_id: string; periodo_id: string; nota: number | null }[],
): MateriaEnCurso[] {
  return clases.map((clase) => {
    const tareas: TareaConNota[] = asignaciones
      .filter((a) => a.origen === clase.origen && a.clase_id === clase.id && esDelPeriodo(a, clase.periodo_id) && (a.tipo === "tarea" || a.tipo === "examen"))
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

  return armarMaterias(clases.filter((c) => !c.cerrada), asignaciones, notas);
}

/**
 * Todas las clases del estudiante (abiertas y cerradas) agrupadas por cuatrimestre,
 * más los cuatrimestres marcados como «no se dará» o activos para mostrar su meta de clases.
 */
export async function materiasConTareasPorCuatrimestre(
  estudianteId: string | null,
): Promise<CuatrimestreConMaterias[]> {
  if (!estudianteId) return [];

  const [clases, asignaciones, notas, periodos] = await Promise.all([
    clasesDelEstudiante(estudianteId),
    asignacionesDelEstudiante(estudianteId),
    consultar<{ origen: string; materia_id: string; periodo_id: string; nota: number | null }>(
      `SELECT 'g360' AS origen, materia_id::text, periodo_id::text, nota::float8 AS nota
         FROM inscripcion_360
        WHERE estudiante_id = $1 AND estado IN ('cursando', 'prematriculada', 'aprobada', 'reprobada')
       UNION ALL
       SELECT 'universidad', materia_id::text, periodo_id::text, nota_final::float8
         FROM inscripcion
        WHERE estudiante_id = $1 AND estado IN ('activa', 'aprobada', 'reprobada')`,
      [estudianteId],
    ),
    consultar<{
      id: string;
      nombre: string;
      estado: string;
      fecha_inicio: string;
      clases_requeridas: number;
      no_se_dara: boolean;
    }>(
      `SELECT id::text, nombre, estado, fecha_inicio::text AS fecha_inicio,
              clases_requeridas, no_se_dara
         FROM periodo
        ORDER BY fecha_inicio DESC`,
    ),
  ]);

  const materias = armarMaterias(clases, asignaciones, notas);
  const porPeriodo = new Map<string, MateriaEnCurso[]>();
  for (const m of materias) {
    const pid = m.clase.periodo_id ?? "sin-periodo";
    const lista = porPeriodo.get(pid) ?? [];
    lista.push(m);
    porPeriodo.set(pid, lista);
  }

  const resultado: CuatrimestreConMaterias[] = [];
  for (const p of periodos) {
    const lista = porPeriodo.get(p.id) ?? [];
    // Mostrar si tiene materias, si está activo o si fue marcado como "no se dará".
    if (lista.length > 0 || p.estado === "activo" || p.no_se_dara) {
      resultado.push({
        periodoId: p.id,
        nombre: p.nombre,
        estado: p.estado,
        fechaInicio: p.fecha_inicio,
        clasesRequeridas: p.clases_requeridas,
        noSeDara: p.no_se_dara,
        materias: lista,
      });
    }
  }

  return resultado;
}
