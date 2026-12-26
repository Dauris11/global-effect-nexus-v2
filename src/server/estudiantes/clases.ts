import { consultar } from "@/lib/db";
import type { OrigenClase } from "@/lib/clases";
import { urlDeAvatar } from "@/lib/supabase/almacen";

/**
 * Las clases del estudiante, sacadas de sus MATRÍCULAS y no de sus tareas: una
 * clase sin ninguna tarea todavía tiene que tener su tarjeta.
 *
 * Carrera: inscripción `activa`. Global Effect 360: `cursando` o
 * `prematriculada`. Además, las CERRADAS (`aprobada`/`reprobada`, al poner la
 * nota final): antes desaparecían y el estudiante perdía sus tareas, comentarios
 * y revisiones de examen. Se ven como `cerrada`, de solo lectura: entregar sigue
 * exigiendo una inscripción abierta (`INSCRITO_EN_ASIGNACION`).
 * Lo mismo vale para `asignacionesDelEstudiante`: si una cambia, cambian las dos.
 */

export type ClaseDelEstudiante = {
  origen: OrigenClase;
  id: string;
  nombre: string;
  codigo: string | null;
  docente: string | null;
  periodo: string | null;
  periodo_id: string | null;
  horario: string | null;
  aula: string | null;
  portada_url: string | null;
  /** Enlace fijo de la clase en línea (Meet, Zoom, Teams…), si el docente lo puso. */
  enlace_virtual: string | null;
  /** Nota final cerrada: la clase se consulta pero ya no se entrega nada. */
  cerrada: boolean;
};

const COLUMNAS_CLASE = `nombre, codigo, docente, periodo, periodo_id, horario, aula, portada_url, enlace_virtual, cerrada`;

export async function clasesDelEstudiante(
  estudianteId: string | null,
): Promise<ClaseDelEstudiante[]> {
  if (!estudianteId) return [];

  const filas = await consultar<ClaseDelEstudiante>(
    `SELECT origen, id, ${COLUMNAS_CLASE}
       FROM (
         SELECT 'universidad' AS origen, m.id, m.nombre, m.codigo,
                m.profesor_nombre AS docente, p.nombre AS periodo,
                p.id AS periodo_id, m.horario, m.aula, m.portada_url,
                m.enlace_virtual, p.fecha_inicio, i.estado <> 'activa' AS cerrada
           FROM inscripcion i
           JOIN materia m ON m.id = i.materia_id
           JOIN periodo p ON p.id = i.periodo_id
          WHERE i.estudiante_id = $1 AND i.estado IN ('activa', 'aprobada', 'reprobada')
         UNION ALL
         SELECT 'g360', m.id, m.nombre, m.codigo,
                d.nombre, p.nombre, p.id, m.horario, m.aula, m.portada_url, m.enlace_virtual, p.fecha_inicio,
                i.estado IN ('aprobada', 'reprobada')
           FROM inscripcion_360 i
           JOIN materia_360 m ON m.id = i.materia_id
           JOIN periodo p ON p.id = i.periodo_id
           LEFT JOIN usuario d ON d.id = m.docente_id
          WHERE i.estudiante_id = $1 AND i.estado IN ('cursando', 'prematriculada', 'aprobada', 'reprobada')
       ) c
      ORDER BY cerrada, (origen = 'g360') DESC, fecha_inicio DESC NULLS LAST, nombre`,
    [estudianteId],
  );
  return filas.map((fila) => ({
    ...fila,
    portada_url: urlDeAvatar(fila.portada_url),
  }));
}

/**
 * Una clase concreta, o `null` si el estudiante NO está matriculado en ella.
 * Es la puerta del detalle: con solo el id de la URL cualquiera vería la clase
 * (y la retroalimentación) de otra persona.
 */
export async function claseDelEstudiante(
  estudianteId: string | null,
  origen: OrigenClase,
  id: string,
): Promise<ClaseDelEstudiante | null> {
  if (!estudianteId) return null;
  const clases = await clasesDelEstudiante(estudianteId);

  return clases.find((c) => c.origen === origen && c.id === id) ?? null;
}

export type SesionDeAsistencia = {
  fecha: string;
  /** `null` = sesión sin marcar todavía: no es lo mismo que ausente. */
  presente: boolean | null;
};

/**
 * Sesiones de la clase en el período del estudiante con su marca. Las fechas
 * salen como texto (`to_char`): un DATE convertido a `Date` puede correrse un
 * día según la zona del proceso.
 */
export async function asistenciaDeClase(
  estudianteId: string,
  clase: ClaseDelEstudiante,
): Promise<SesionDeAsistencia[]> {
  if (!clase.periodo_id) return [];

  if (clase.origen === "g360") {
    return consultar<SesionDeAsistencia>(
      `SELECT to_char(s.fecha, 'YYYY-MM-DD') AS fecha, a.presente
         FROM inscripcion_360 i
         JOIN sesion_360 s ON s.materia_360_id = i.materia_id AND s.periodo_id = i.periodo_id
         LEFT JOIN asistencia_360 a ON a.sesion_id = s.id AND a.inscripcion_id = i.id
        WHERE i.estudiante_id = $1 AND i.materia_id = $2 AND i.periodo_id = $3
          AND i.estado IN ('cursando', 'prematriculada', 'aprobada', 'reprobada')
        ORDER BY s.fecha DESC`,
      [estudianteId, clase.id, clase.periodo_id],
    );
  }

  return consultar<SesionDeAsistencia>(
    `SELECT to_char(s.fecha, 'YYYY-MM-DD') AS fecha, a.presente
       FROM inscripcion i
       JOIN sesion_materia s ON s.materia_id = i.materia_id AND s.periodo_id = i.periodo_id
       LEFT JOIN asistencia_materia a ON a.sesion_id = s.id AND a.inscripcion_id = i.id
      WHERE i.estudiante_id = $1 AND i.materia_id = $2 AND i.periodo_id = $3
        AND i.estado IN ('activa', 'aprobada', 'reprobada')
      ORDER BY s.fecha DESC`,
    [estudianteId, clase.id, clase.periodo_id],
  );
}
