import { consultar } from "@/lib/db";
import { EXAMEN_PUBLICADO } from "@/server/compartidos/archivo-entrega";

/**
 * Aula virtual del estudiante (tablas `asignacion` y `entrega_estudiante` de la
 * migración 0021).
 *
 * Es de solo lectura, y no por falta de tiempo: subir la entrega necesita el
 * bucket de Supabase Storage, que es trabajo del sprint S5 junto con el flujo
 * OCR → Expediente. Mientras no exista, la pantalla muestra el estado que el
 * docente registra desde su portal —pendiente, entregado, calificado, tarde— sin
 * ofrecer un botón que no guardaría el archivo en ningún sitio.
 *
 * `comentario_profesor` sí se muestra: es la devolución escrita para él. Lo que
 * no se trae es nada de otros estudiantes: el JOIN con `entrega_estudiante` va
 * atado a `$1` en la propia condición del LEFT JOIN, no en el WHERE, para que
 * una asignación sin entrega siga apareciendo en vez de desaparecer de la lista.
 */

export type AsignacionDelEstudiante = {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: "tarea" | "examen" | "material" | "anuncio";
  archivo_url: string | null;
  /**
   * Los TIMESTAMPTZ llegan como `Date`, sin pasar por texto: `pg` ya los
   * convierte y `fechas.ts` acepta ambos. Las columnas DATE sí se piden como
   * texto en el resto del proyecto, porque ahí convertir a `Date` puede correr
   * el día según la zona del proceso.
   */
  fecha_publicacion: Date;
  fecha_vencimiento: Date | null;
  materia: string;
  materia_codigo: string | null;
  /** Clase de Global Effect 360 o materia de la carrera: son programas distintos. */
  origen: "g360" | "universidad";
  /** Id de la materia (de la carrera o de 360): con `origen` identifica la clase. */
  clase_id: string;
  /** Período de la tarea; `null` en las anteriores a la 0069, que valen para todos. */
  periodo_id: string | null;
  docente_nombre?: string | null;
  /** `null` cuando el docente aún no ha abierto una fila de entrega. */
  estado_entrega: "pendiente" | "entregado" | "calificado" | "tarde" | null;
  fecha_entrega: Date | null;
  calificacion: number | null;
  comentario_profesor: string | null;
  /** Lo calcula la base: vencida y sin entregar. */
  vencida: boolean;
  // Campos Moodle
  limite_mb?: number;
  formatos_permitidos?: string[];
  modo_entrega?: string;
  /** Examen con preguntas (0188): se toma en su pantalla, no se entrega aquí. */
  con_preguntas?: boolean;
  puntaje_maximo?: number;
  /** Lo que pesa en la nota final propuesta (0069); 1 si no se fijó. */
  peso?: number;
  permite_entregas_tardias?: boolean;
  instrucciones_entrega?: string | null;
  entrega_id?: string | null;
  entrega_archivo_url?: string | null;
  entrega_archivo_nombre?: string | null;
  entrega_archivo_tamano_mb?: number | null;
  entrega_archivo_formato?: string | null;
  entrega_texto_respuesta?: string | null;
  entrega_comentario_estudiante?: string | null;
  revisada_por_nombre?: string | null;
  revisada_en?: string | null;
  clase_cerrada?: boolean;
};

/**
 * ¿La tarea es de este intento de la materia? La misma clase de 360 se repite en otro período con el mismo id. Una
 * materia de la carrera no: tiene la suya propia en cada período, y ahí no hay nada que separar.
 */
export const esDelPeriodo = (a: { origen: string; periodo_id: string | null }, periodoId: string | null) =>
  a.origen !== "g360" || a.periodo_id === null || a.periodo_id === periodoId;

/**
 * Asignaciones de las materias en las que el estudiante está inscrito, también las de clases con la nota
 * final cerrada (`clase_cerrada`), que se consultan pero ya no se entregan.
 *
 * Una tarea cuelga de una materia universitaria o de una de Global Effect
 * 360, exactamente de una (CHECK `asignacion_una_sola_unidad`, 0047): no hay
 * tareas sueltas que repartir a todo el mundo.
 */
export async function asignacionesDelEstudiante(
  estudianteId: string | null,
): Promise<AsignacionDelEstudiante[]> {
  if (!estudianteId) return [];
  return consultar<AsignacionDelEstudiante>(
    `SELECT a.id,
            a.titulo,
            a.descripcion,
            a.tipo::text AS tipo,
            a.archivo_url,
            a.fecha_publicacion,
            a.fecha_vencimiento,
            coalesce(m.nombre, m360.nombre, 'Asignatura') AS materia,
            coalesce(m.codigo, m360.codigo) AS materia_codigo,
            CASE WHEN a.materia_360_id IS NOT NULL THEN 'g360' ELSE 'universidad' END AS origen,
            coalesce(a.materia_id, a.materia_360_id) AS clase_id,
            a.periodo_id,
            doc.nombre AS docente_nombre,
            coalesce(e.estado::text, 'pendiente') AS estado_entrega,
            e.fecha_entrega,
            e.calificacion::float8 AS calificacion,
            e.comentario_profesor,
            (a.fecha_vencimiento IS NOT NULL
             AND a.fecha_vencimiento < now()
             AND coalesce(e.estado::text, 'pendiente') = 'pendiente') AS vencida,
            coalesce(a.limite_mb, 15)::int AS limite_mb,
            coalesce(a.formatos_permitidos, ARRAY['pdf', 'docx', 'zip'])::text[] AS formatos_permitidos,
            a.modo_entrega,
            EXISTS (SELECT 1 FROM examen_pregunta q WHERE q.asignacion_id = a.id) AS con_preguntas,
            coalesce(a.puntaje_maximo, 100.00)::float8 AS puntaje_maximo,
            coalesce(a.peso, 1)::float8 AS peso,
            coalesce(a.permite_entregas_tardias, true) AS permite_entregas_tardias,
            a.instrucciones_entrega,
            e.id AS entrega_id,
            e.archivo_url AS entrega_archivo_url,
            e.archivo_nombre AS entrega_archivo_nombre,
            e.archivo_tamano_mb::float8 AS entrega_archivo_tamano_mb,
            e.archivo_formato AS entrega_archivo_formato,
            e.texto_respuesta AS entrega_texto_respuesta,
            e.comentario_estudiante AS entrega_comentario_estudiante,
            rev.nombre AS revisada_por_nombre,
            e.revisada_en::text AS revisada_en,
            -- Nota final ya cerrada: se consulta, no se entrega (ver clasesDelEstudiante).
            NOT (
              a.materia_id IN (SELECT i.materia_id FROM inscripcion i
                                WHERE i.estudiante_id = $1 AND i.estado = 'activa')
              OR EXISTS (SELECT 1 FROM inscripcion_360 i360
                          WHERE i360.materia_id = a.materia_360_id AND i360.estudiante_id = $1
                            AND i360.estado IN ('cursando', 'prematriculada')
                            AND (a.periodo_id IS NULL OR a.periodo_id = i360.periodo_id))
            ) AS clase_cerrada
       FROM asignacion a
       LEFT JOIN materia m ON m.id = a.materia_id
       LEFT JOIN materia_360 m360 ON m360.id = a.materia_360_id
       LEFT JOIN usuario doc ON doc.id = a.creada_por_id
       LEFT JOIN entrega_estudiante e
         ON e.asignacion_id = a.id
        AND e.estudiante_id = $1
       LEFT JOIN usuario rev ON rev.id = e.revisada_por_id
      WHERE a.id = ANY (ARRAY(
        -- Primero solo las tareas de SUS clases, por índice: el OR de abajo obligaba a recorrer las de todo el portal.
        SELECT x.id FROM inscripcion i JOIN asignacion x ON x.materia_id = i.materia_id WHERE i.estudiante_id = $1
        UNION
        SELECT x.id FROM inscripcion_360 i JOIN asignacion x ON x.materia_360_id = i.materia_id WHERE i.estudiante_id = $1
      ))
        AND (
        a.materia_id IN (
          SELECT i.materia_id FROM inscripcion i
           WHERE i.estudiante_id = $1 AND i.estado IN ('activa', 'aprobada', 'reprobada')
        )
        OR
        -- Una tarea con período solo es de las inscripciones de ESE período
        -- (nula = anterior a la 0069, visible para todas): quien repite la
        -- materia no hereda las tareas del intento anterior.
        EXISTS (
          SELECT 1 FROM inscripcion_360 i360
           WHERE i360.materia_id = a.materia_360_id
             AND i360.estudiante_id = $1
             AND i360.estado IN ('cursando', 'prematriculada', 'aprobada', 'reprobada')
             AND (a.periodo_id IS NULL OR a.periodo_id = i360.periodo_id)
        )
      )
        AND ${EXAMEN_PUBLICADO}
      ORDER BY a.fecha_vencimiento ASC NULLS LAST, a.fecha_publicacion DESC`,
    [estudianteId],
  );
}
