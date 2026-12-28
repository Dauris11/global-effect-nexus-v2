import { consultar, consultarUna } from "@/lib/db";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { fotoDeEstudiante } from "@/server/personas/foto";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { calcularNotaFinal } from "@/lib/nota-final";
import type { PlantillaDeTarea } from "@/lib/clase-docente";
import { sqlEntregaViva } from "@/server/profesor/entrega-viva";

/**
 * Gestión académica: las clases de Global Effect 360 y las materias del docente.
 *
 * Quién ve qué se decide con un solo parámetro, `docenteId`:
 *
 *   · Con un id → solo lo suyo. Es el caso del rol `docente`.
 *   · Con `null` → todo. Es el caso de `admin` y `owner`, que gestionan el
 *     programa completo.
 *
 * El `null` es explícito y no un valor por omisión: quien llama tiene que
 * decidirlo mirando el rol, y así no hay forma de acabar viéndolo todo por
 * haberse dejado un argumento.
 *
 * Desde la 0047 no hay cursos técnicos: 360 es la única formación propia de la
 * Fundación y ocupa su lugar. El catálogo lo siguen administrando admin y super
 * admin; el profesor ve sus clases, les pone tareas y cierra la nota final.
 */

export type Clase360 = {
  id: string;
  nombre: string;
  codigo: string | null;
  creditos: number;
  activa: boolean;
  horario: string | null;
  aula: string | null;
  /** Estudiantes con la materia prematriculada o cursando. */
  inscritos: number;
  tareas: number;
  /** Inscritos con la nota final ya puesta, para saber si la clase está al día. */
  con_nota: number;
  promedio: number | null;
};

/**
 * Clases de Global Effect 360 de un docente.
 *
 * El docente pone tareas y la nota final, pero no toca el catálogo —crear una
 * materia o retirarla—: eso lo administran admin y super admin en
 * `/academico/global-effect-360/prematricula`. La separación la sostiene el permiso: el docente no
 * tiene `academico.escribir`.
 *
 * Inscritos, nota y promedio se cuentan sobre las MISMAS inscripciones, las no retiradas (antes
 * «Inscritos» excluía a quien ya terminó y salían más notas que inscritos). La nota y el promedio, así: quien se
 * dio de baja no está en la clase, y su `NULL` bajaría el "al día" sin motivo.
 */
export async function clases360(docenteId: string | null): Promise<Clase360[]> {
  return consultar<Clase360>(
    `SELECT m.id,
            m.nombre,
            m.codigo,
            m.creditos,
            m.activa,
            m.horario,
            m.aula,
            (SELECT count(*)::int
               FROM inscripcion_360 i
              WHERE i.materia_id = m.id
                AND i.estado <> 'retirada') AS inscritos,
            (SELECT count(*)::int
               FROM asignacion a
              WHERE a.materia_360_id = m.id
                AND a.tipo IN ('tarea', 'examen')) AS tareas,
            (SELECT count(*)::int
               FROM inscripcion_360 i
              WHERE i.materia_id = m.id
                AND i.estado <> 'retirada'
                AND i.nota IS NOT NULL) AS con_nota,
            (SELECT round(avg(i.nota), 2)::float8
               FROM inscripcion_360 i
              WHERE i.materia_id = m.id
                AND i.estado <> 'retirada') AS promedio
       FROM materia_360 m
      WHERE ($1::uuid IS NULL OR m.docente_id = $1)
      ORDER BY m.activa DESC, m.orden, m.nombre`,
    [docenteId],
  );
}

export type InscritoEn360 = {
  /** Id de la inscripción: es lo que se califica, no el estudiante. */
  id: string;
  estudiante_id: string;
  nombre: string;
  /** Ruta en el SQL, URL al salir de aquí; `null` → avatar por defecto. */
  foto: string | null;
  estado: string;
  periodo: string | null;
  ronda: number;
  nota: number | null;
  /**
   * Nota final sugerida con las tareas DE SU PERÍODO (`calcularNotaFinal`).
   * Es una propuesta: el profesor decide la nota.
   */
  notaPropuesta: number | null;
  entregadas: number;
  /** Tareas evaluables del período de esta inscripción. */
  tareas: number;
  /** Quién dio la materia por aprobada o reprobada, y cuándo. */
  decidida_por: string | null;
  decidida_en: Date | null;
};

type FilaInscrito = Omit<InscritoEn360, "notaPropuesta" | "entregadas" | "tareas">;

type FilaTareaDeInscrito = {
  inscripcion_id: string;
  tipo: string;
  peso: number;
  puntaje_maximo: number;
  fecha_vencimiento: Date | null;
  calificacion: number | null;
  entregada: boolean;
};

/** Las tareas evaluables de cada inscripción, ya filtradas por su período. */
async function tareasPorInscripcion(
  materiaId: string | null,
  inscripcionId: string | null,
): Promise<Map<string, FilaTareaDeInscrito[]>> {
  const tareas = await consultar<FilaTareaDeInscrito>(
    `SELECT i.id AS inscripcion_id,
            a.tipo::text AS tipo,
            a.peso::float8 AS peso,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            a.fecha_vencimiento,
            d.calificacion::float8 AS calificacion,
            coalesce(d.estado IN ('entregado', 'tarde', 'calificado'), false) AS entregada
       FROM inscripcion_360 i
       JOIN asignacion a
         ON a.materia_360_id = i.materia_id
        AND a.tipo IN ('tarea', 'examen')
        AND (a.periodo_id IS NULL OR a.periodo_id = i.periodo_id)
       LEFT JOIN entrega_estudiante d
         ON d.asignacion_id = a.id AND d.estudiante_id = i.estudiante_id
      WHERE ($1::uuid IS NULL OR i.materia_id = $1)
        AND ($2::uuid IS NULL OR i.id = $2)`,
    [materiaId, inscripcionId],
  );

  const porInscripcion = new Map<string, FilaTareaDeInscrito[]>();
  for (const tarea of tareas) {
    const lista = porInscripcion.get(tarea.inscripcion_id) ?? [];
    lista.push(tarea);
    porInscripcion.set(tarea.inscripcion_id, lista);
  }

  return porInscripcion;
}

function proponer(tareas: readonly FilaTareaDeInscrito[]): number | null {
  return calcularNotaFinal(
    tareas.map((t) => ({
      tipo: t.tipo,
      peso: t.peso,
      puntajeMaximo: t.puntaje_maximo,
      calificacion: t.calificacion,
      vence: t.fecha_vencimiento,
      entregada: t.entregada,
    })),
  ).propuesta;
}

/**
 * La propuesta de UNA inscripción, calculada en el servidor.
 *
 * La usa la acción de calificar para dejar constancia de si el profesor anuló
 * la propuesta: no se fía de lo que mande el formulario.
 */
export async function propuestaDeInscripcion(
  inscripcionId: string,
): Promise<number | null> {
  const mapa = await tareasPorInscripcion(null, inscripcionId);

  return proponer(mapa.get(inscripcionId) ?? []);
}

/**
 * Los inscritos de una clase de 360, con su avance y su nota.
 *
 * Las tareas de cada inscrito son las de SU período: una con `periodo_id = P`
 * solo cuenta para inscripciones de P, y una con `periodo_id` nulo (anterior a
 * la 0069) cuenta para todas. Así quien repite la materia no hereda las notas
 * del intento anterior.
 */
export async function inscritosDeClase360(
  materiaId: string,
): Promise<InscritoEn360[]> {
  const [inscritos, porInscripcion] = await Promise.all([
    consultar<FilaInscrito>(
      `SELECT i.id,
              e.id AS estudiante_id,
              e.nombre,
              ${fotoDeEstudiante("e")} AS foto,
              i.estado,
              p.nombre AS periodo,
              i.ronda,
              i.nota::float8 AS nota,
              u.nombre AS decidida_por,
              i.decidida_en
         FROM inscripcion_360 i
         JOIN estudiante e ON e.id = i.estudiante_id
         LEFT JOIN periodo p ON p.id = i.periodo_id
         LEFT JOIN usuario u ON u.id = i.decidida_por
        WHERE i.materia_id = $1 AND i.estado <> 'retirada'
        ORDER BY p.fecha_inicio DESC NULLS LAST, i.ronda, e.nombre`,
      [materiaId],
    ),
    tareasPorInscripcion(materiaId, null),
  ]);

  return inscritos.map((inscrito) => {
    const suyas = porInscripcion.get(inscrito.id) ?? [];

    return {
      ...inscrito,
      foto: urlDeAvatar(inscrito.foto),
      notaPropuesta: proponer(suyas),
      entregadas: suyas.filter((t) => t.entregada).length,
      tareas: suyas.length,
    };
  });
}

export type PeriodoParaTarea = {
  id: string;
  nombre: string;
  /** Hoy cae dentro del período: es el que se propone por defecto. */
  vigente: boolean;
};

/**
 * Los períodos donde cada clase tiene inscritos, para elegir a cuál pertenece
 * una tarea nueva. Con `docenteId` solo las clases de esa persona.
 *
 * Solo inscripciones no retiradas: una tarea en un período donde nadie cursa
 * no la vería nadie.
 */
export async function periodosParaTareas360(
  docenteId: string | null,
): Promise<Record<string, PeriodoParaTarea[]>> {
  const filas = await consultar<PeriodoParaTarea & { materia_id: string }>(
    `SELECT DISTINCT i.materia_id, p.id, p.nombre, p.fecha_inicio,
            (${SQL_HOY_RD} BETWEEN p.fecha_inicio AND p.fecha_fin) AS vigente
       FROM inscripcion_360 i
       JOIN materia_360 m ON m.id = i.materia_id
       JOIN periodo p ON p.id = i.periodo_id
      WHERE i.estado <> 'retirada'
        AND ($1::uuid IS NULL OR m.docente_id = $1)
      ORDER BY p.fecha_inicio DESC`,
    [docenteId],
  );

  const resultado: Record<string, PeriodoParaTarea[]> = {};
  for (const { materia_id, id, nombre, vigente } of filas) {
    (resultado[materia_id] ??= []).push({ id, nombre, vigente });
  }

  return resultado;
}

export type AsignacionDeClase360 = {
  id: string;
  materia_id: string;
  titulo: string;
  descripcion: string | null;
  tipo: "tarea" | "examen" | "material" | "anuncio";
  periodo: string | null;
  fecha_vencimiento: string | null;
  peso: number;
  puntaje_maximo: number;
  archivo_url: string | null;
  modo_entrega: string;
  formatos: string[] | null;
  /** Cantidad de entregas enviadas por estudiantes para esta asignación. */
  entregas: number;
};

/**
 * Asignaciones (tareas, exámenes, materiales y anuncios) publicadas en cada
 * clase de Global Effect 360 visible para el docente o coordinación.
 */
export async function asignacionesDeClases360(
  docenteId: string | null,
): Promise<Record<string, AsignacionDeClase360[]>> {
  const filas = await consultar<AsignacionDeClase360>(
    `SELECT a.id,
            a.materia_360_id AS materia_id,
            a.titulo,
            a.descripcion,
            a.tipo::text AS tipo,
            p.nombre AS periodo,
            to_char(a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') AS fecha_vencimiento,
            coalesce(a.peso, 1)::float8 AS peso,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            a.archivo_url,
            a.modo_entrega,
            a.formatos_permitidos AS formatos,
            (SELECT count(*)::int
               FROM entrega_estudiante d
              WHERE d.asignacion_id = a.id
                AND d.estado IN ('entregado', 'tarde', 'calificado')) AS entregas
       FROM asignacion a
       JOIN materia_360 m ON m.id = a.materia_360_id
       LEFT JOIN periodo p ON p.id = a.periodo_id
      WHERE ($1::uuid IS NULL OR m.docente_id = $1)
      ORDER BY a.fecha_publicacion DESC`,
    [docenteId],
  );

  const resultado: Record<string, AsignacionDeClase360[]> = {};
  for (const fila of filas) {
    (resultado[fila.materia_id] ??= []).push(fila);
  }

  return resultado;
}

export type MateriaDelDocente = {
  id: string;
  nombre: string;
  codigo: string | null;
  creditos: number;
  estado: string;
  horario: string | null;
  aula: string | null;
  periodo_id: string | null;
  periodo: string | null;
  periodo_inicio: string | null;
  periodo_fin: string | null;
  /** Matriculados activos en la materia y tareas que tiene puestas. */
  inscritos: number;
  tareas: number;
  /** Inscritos con nota final registrada y promedio de la materia. */
  con_nota: number;
  promedio: number | null;
};

/**
 * Las materias asignadas a nombre del docente por administración.
 *
 * Filtra por `profesor_usuario_id` y NUNCA por `profesor_nombre`.
 */
export async function materiasDelDocente(
  docenteId: string | null,
): Promise<MateriaDelDocente[]> {
  return consultar<MateriaDelDocente>(
    `SELECT m.id,
            m.nombre,
            m.codigo,
            coalesce(m.creditos, 0) AS creditos,
            m.estado,
            m.horario,
            m.aula,
            m.periodo_id,
            p.nombre AS periodo,
            to_char(p.fecha_inicio, 'YYYY-MM-DD') AS periodo_inicio,
            to_char(p.fecha_fin, 'YYYY-MM-DD') AS periodo_fin,
            (SELECT count(*)::int
               FROM inscripcion i
              WHERE i.materia_id = m.id
                AND i.estado <> 'retirada') AS inscritos,
            (SELECT count(*)::int FROM asignacion a WHERE a.materia_id = m.id
                                                      AND a.tipo IN ('tarea', 'examen')) AS tareas,
            (SELECT count(*)::int
               FROM inscripcion i
              WHERE i.materia_id = m.id
                AND i.estado <> 'retirada'
                AND i.nota_final IS NOT NULL) AS con_nota,
            (SELECT round(avg(i.nota_final), 2)::float8
               FROM inscripcion i
              WHERE i.materia_id = m.id
                AND i.estado <> 'retirada') AS promedio
       FROM materia m
       LEFT JOIN periodo p ON p.id = m.periodo_id
      WHERE ($1::uuid IS NULL OR m.profesor_usuario_id = $1)
      ORDER BY m.estado, p.fecha_inicio DESC NULLS LAST, m.nombre`,
    [docenteId],
  );
}

export type InscritoEnMateria = {
  id: string;
  estudiante_id: string;
  nombre: string;
  /** Ruta en el SQL, URL al salir de aquí; `null` → avatar por defecto. */
  foto: string | null;
  estado: string;
  periodo: string | null;
  periodo_id: string;
  nota_final: number | null;
  /** Nota final sugerida con las tareas evaluables de la materia (`calcularNotaFinal`). */
  notaPropuesta: number | null;
  entregadas: number;
  tareas: number;
  asistenciaPorcentaje: number | null;
};

type FilaInscritoMateria = Omit<
  InscritoEnMateria,
  "notaPropuesta" | "entregadas" | "tareas"
>;

/** Las tareas evaluables de cada inscripción en una materia asignada. */
async function tareasPorInscripcionMateria(
  materiaId: string,
): Promise<Map<string, FilaTareaDeInscrito[]>> {
  const tareas = await consultar<FilaTareaDeInscrito>(
    `SELECT i.id AS inscripcion_id,
            a.tipo::text AS tipo,
            a.peso::float8 AS peso,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            a.fecha_vencimiento,
            d.calificacion::float8 AS calificacion,
            coalesce(d.estado IN ('entregado', 'tarde', 'calificado'), false) AS entregada
       FROM inscripcion i
       JOIN asignacion a
         ON a.materia_id = i.materia_id
        AND a.tipo IN ('tarea', 'examen')
        AND (a.periodo_id IS NULL OR a.periodo_id = i.periodo_id)
       LEFT JOIN entrega_estudiante d
         ON d.asignacion_id = a.id AND d.estudiante_id = i.estudiante_id
      WHERE i.materia_id = $1
        AND i.estado <> 'retirada'`,
    [materiaId],
  );

  const porInscripcion = new Map<string, FilaTareaDeInscrito[]>();
  for (const tarea of tareas) {
    const lista = porInscripcion.get(tarea.inscripcion_id) ?? [];
    lista.push(tarea);
    porInscripcion.set(tarea.inscripcion_id, lista);
  }

  return porInscripcion;
}

/** Estudiantes inscritos en una materia asignada al docente, con avance y nota propuesta. */
export async function inscritosDeMateria(
  materiaId: string,
): Promise<InscritoEnMateria[]> {
  const [inscritos, porInscripcion] = await Promise.all([
    consultar<FilaInscritoMateria>(
      `SELECT i.id,
              e.id AS estudiante_id,
              e.nombre,
              ${fotoDeEstudiante("e")} AS foto,
              i.estado::text AS estado,
              p.nombre AS periodo,
              i.periodo_id,
              i.nota_final::float8 AS nota_final,
              (SELECT CASE
                        WHEN count(am.sesion_id) = 0 THEN NULL
                        ELSE round(
                          100.0 * count(*) FILTER (WHERE am.presente IS TRUE)
                          / count(am.sesion_id)
                        )::int
                      END
                 FROM sesion_materia sm
                 JOIN asistencia_materia am
                   ON am.sesion_id = sm.id AND am.inscripcion_id = i.id
                WHERE sm.materia_id = i.materia_id
                  AND sm.periodo_id = i.periodo_id) AS "asistenciaPorcentaje"
         FROM inscripcion i
         JOIN estudiante e ON e.id = i.estudiante_id
         LEFT JOIN periodo p ON p.id = i.periodo_id
        WHERE i.materia_id = $1
          AND i.estado <> 'retirada'
        ORDER BY e.nombre`,
      [materiaId],
    ),
    tareasPorInscripcionMateria(materiaId),
  ]);

  return inscritos.map((inscrito) => {
    const suyas = porInscripcion.get(inscrito.id) ?? [];

    return {
      ...inscrito,
      foto: urlDeAvatar(inscrito.foto),
      notaPropuesta: proponer(suyas),
      entregadas: suyas.filter((t) => t.entregada).length,
      tareas: suyas.length,
    };
  });
}

/** Asignaciones publicadas en cada materia universitaria asignada al docente. */
export async function asignacionesDeMaterias(
  docenteId: string | null,
): Promise<Record<string, AsignacionDeClase360[]>> {
  const filas = await consultar<AsignacionDeClase360>(
    `SELECT a.id,
            a.materia_id,
            a.titulo,
            a.descripcion,
            a.tipo::text AS tipo,
            p.nombre AS periodo,
            to_char(a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') AS fecha_vencimiento,
            coalesce(a.peso, 1)::float8 AS peso,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            a.archivo_url,
            a.modo_entrega,
            a.formatos_permitidos AS formatos,
            (SELECT count(*)::int
               FROM entrega_estudiante d
              WHERE d.asignacion_id = a.id
                AND d.estado IN ('entregado', 'tarde', 'calificado')) AS entregas
       FROM asignacion a
       JOIN materia m ON m.id = a.materia_id
       LEFT JOIN periodo p ON p.id = a.periodo_id
      WHERE ($1::uuid IS NULL OR m.profesor_usuario_id = $1)
      ORDER BY a.fecha_publicacion DESC`,
    [docenteId],
  );

  const resultado: Record<string, AsignacionDeClase360[]> = {};
  for (const fila of filas) {
    (resultado[fila.materia_id] ??= []).push(fila);
  }

  return resultado;
}

/** Entregas de tareas en las materias universitarias del docente. */
export async function entregasDeMaterias(
  docenteId: string | null,
): Promise<(EntregaPorRevisar & { asignacion_id: string })[]> {
  return consultar<EntregaPorRevisar & { asignacion_id: string }>(
    `SELECT d.id,
            d.asignacion_id,
            a.materia_id,
            a.materia_360_id,
            a.titulo AS asignacion,
            m.nombre AS unidad,
            e.nombre AS estudiante,
            d.estado::text AS estado,
            d.fecha_entrega,
            d.archivo_url,
            d.texto_respuesta,
            d.calificacion::float8 AS calificacion,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            d.comentario_profesor
       FROM entrega_estudiante d
       JOIN asignacion a ON a.id = d.asignacion_id
       JOIN estudiante e ON e.id = d.estudiante_id
       JOIN materia m ON m.id = a.materia_id
      WHERE d.estado IN ('entregado', 'tarde', 'calificado') AND ${sqlEntregaViva("d", "a")}
        AND ($1::uuid IS NULL OR m.profesor_usuario_id = $1)
      ORDER BY d.fecha_entrega DESC NULLS LAST, e.nombre`,
    [docenteId],
  );
}

export type EntregaPorRevisar = {
  id: string;
  asignacion_id?: string;
  materia_id?: string | null;
  materia_360_id?: string | null;
  asignacion: string;
  unidad: string;
  estudiante: string;
  estado: string;
  fecha_entrega: Date | null;
  archivo_url: string | null;
  /** La respuesta que el estudiante escribió en la plataforma. */
  texto_respuesta: string | null;
  calificacion: number | null;
  /** Escala de ESTA tarea: la nota va de 0 a aquí. */
  puntaje_maximo: number;
  comentario_profesor: string | null;
};

/**
 * Todas las entregas (pendientes de calificar y ya calificadas) de las tareas
 * publicadas en las clases de Global Effect 360 del docente.
 *
 * Permite desplegar una publicación desde la lista de su clase para revisar qué
 * subió cada estudiante o corregir una calificación ya puesta.
 */
export async function entregasDeClases360(
  docenteId: string | null,
): Promise<(EntregaPorRevisar & { asignacion_id: string })[]> {
  return consultar<EntregaPorRevisar & { asignacion_id: string }>(
    `SELECT d.id,
            d.asignacion_id,
            a.materia_id,
            a.materia_360_id,
            a.titulo AS asignacion,
            m3.nombre AS unidad,
            e.nombre AS estudiante,
            d.estado::text AS estado,
            d.fecha_entrega,
            d.archivo_url,
            d.texto_respuesta,
            d.calificacion::float8 AS calificacion,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            d.comentario_profesor
       FROM entrega_estudiante d
       JOIN asignacion  a  ON a.id = d.asignacion_id
       JOIN estudiante  e  ON e.id = d.estudiante_id
       JOIN materia_360 m3 ON m3.id = a.materia_360_id
      WHERE d.estado IN ('entregado', 'tarde', 'calificado') AND ${sqlEntregaViva("d", "a")}
        AND ($1::uuid IS NULL OR m3.docente_id = $1)
      ORDER BY d.fecha_entrega DESC NULLS LAST, e.nombre`,
    [docenteId],
  );
}

/**
 * Entregas que esperan revisión, de las clases de este docente.
 *
 * `coalesce` de los dos nombres posibles: la tarea cuelga de una materia
 * universitaria o de una materia de 360, y la pantalla necesita decir de cuál
 * sin preguntar dos veces.
 */
export async function entregasPorRevisar(
  docenteId: string | null,
  limite = 30,
): Promise<EntregaPorRevisar[]> {
  return consultar<EntregaPorRevisar>(
    `SELECT d.id,
            d.asignacion_id,
            a.materia_id,
            a.materia_360_id,
            a.titulo AS asignacion,
            coalesce(mu.nombre, m3.nombre, '—') AS unidad,
            e.nombre AS estudiante,
            d.estado,
            d.fecha_entrega,
            d.archivo_url,
            d.texto_respuesta,
            d.calificacion::float8 AS calificacion,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            d.comentario_profesor
       FROM entrega_estudiante d
       JOIN asignacion  a  ON a.id = d.asignacion_id
       JOIN estudiante  e  ON e.id = d.estudiante_id
       LEFT JOIN materia     mu ON mu.id = a.materia_id
       LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
      WHERE d.estado IN ('entregado', 'tarde') AND ${sqlEntregaViva("d", "a")}
        AND ($1::uuid IS NULL
             OR mu.profesor_usuario_id = $1
             OR m3.docente_id          = $1)
      ORDER BY d.fecha_entrega DESC NULLS LAST
      LIMIT $2`,
    [docenteId, limite],
  );
}

/**
 * Todas las entregas —por calificar y ya calificadas— de las tareas de las
 * clases de este docente, universitarias y de 360. Es lo que alimenta el
 * revisor: una sola consulta para los dos tipos de clase.
 */
export async function entregasDelDocente(
  docenteId: string | null,
  limite = 500,
): Promise<(EntregaPorRevisar & { asignacion_id: string; con_preguntas: boolean })[]> {
  return consultar<EntregaPorRevisar & { asignacion_id: string; con_preguntas: boolean }>(
    `SELECT d.id,
            d.asignacion_id,
            a.materia_id,
            a.materia_360_id,
            a.titulo AS asignacion,
            coalesce(mu.nombre, m3.nombre, '—') AS unidad,
            e.nombre AS estudiante,
            d.estado::text AS estado,
            d.fecha_entrega,
            d.archivo_url,
            d.texto_respuesta,
            d.calificacion::float8 AS calificacion,
            coalesce(a.puntaje_maximo, 100)::float8 AS puntaje_maximo,
            d.comentario_profesor,
            EXISTS (SELECT 1 FROM examen_pregunta q WHERE q.asignacion_id = a.id) AS con_preguntas
       FROM entrega_estudiante d
       JOIN asignacion  a  ON a.id = d.asignacion_id
       JOIN estudiante  e  ON e.id = d.estudiante_id
       LEFT JOIN materia     mu ON mu.id = a.materia_id
       LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
      WHERE d.estado IN ('entregado', 'tarde', 'calificado') AND ${sqlEntregaViva("d", "a")}
        AND ($1::uuid IS NULL
             OR mu.profesor_usuario_id = $1
             OR m3.docente_id          = $1)
      ORDER BY a.titulo, e.nombre
      LIMIT $2`,
    [docenteId, limite],
  );
}

export type CifrasDocente = {
  clases_360: number;
  estudiantes: number;
  por_revisar: number;
};

/** Las cifras de cabecera del portal del profesor. */
export async function cifrasDocente(
  docenteId: string | null,
): Promise<CifrasDocente> {
  const fila = await consultarUna<CifrasDocente>(
    `SELECT (SELECT count(*)::int FROM materia_360 m
              WHERE m.activa
                AND ($1::uuid IS NULL OR m.docente_id = $1)) AS clases_360,
            (SELECT count(DISTINCT est_id)::int
               FROM (
                 SELECT i.estudiante_id AS est_id
                   FROM inscripcion_360 i
                   JOIN materia_360 m ON m.id = i.materia_id
                  WHERE i.estado IN ('prematriculada', 'cursando')
                    AND ($1::uuid IS NULL OR m.docente_id = $1)
                 UNION
                 SELECT ic.estudiante_id AS est_id
                   FROM inscripcion ic
                   JOIN materia mu ON mu.id = ic.materia_id
                  WHERE ic.estado <> 'retirada'
                    AND ($1::uuid IS NULL OR mu.profesor_usuario_id = $1)
               ) t) AS estudiantes,
            (SELECT count(*)::int
               FROM entrega_estudiante d
               JOIN asignacion a ON a.id = d.asignacion_id
               LEFT JOIN materia     mu ON mu.id = a.materia_id
                       LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
              WHERE d.estado IN ('entregado', 'tarde') AND ${sqlEntregaViva("d", "a")}
                AND ($1::uuid IS NULL
                     OR mu.profesor_usuario_id = $1
                             OR m3.docente_id          = $1)) AS por_revisar`,
    [docenteId],
  );

  return fila ?? { clases_360: 0, estudiantes: 0, por_revisar: 0 };
}

/** Total de entregas ya calificadas en las clases y materias del docente. */
export async function entregasCalificadasDocente(
  docenteId: string | null,
): Promise<number> {
  const fila = await consultarUna<{ total: number }>(
    `SELECT count(*)::int AS total
       FROM entrega_estudiante d
       JOIN asignacion a ON a.id = d.asignacion_id
       LEFT JOIN materia mu ON mu.id = a.materia_id
       LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
      WHERE d.estado = 'calificado'
        AND ($1::uuid IS NULL
             OR mu.profesor_usuario_id = $1
             OR m3.docente_id = $1)`,
    [docenteId],
  );
  return fila?.total ?? 0;
}

export type ActividadCalendarioDocente = {
  id: string;
  categoria: "reunion" | "tarea" | "evento";
  titulo: string;
  subtitulo: string;
  fecha: string; // YYYY-MM-DD
  hora: string | null;
  href: string;
};

/**
 * Actividades del calendario del docente: vencimientos de tareas publicadas,
 * reuniones convocadas y eventos institucionales próximos.
 */
export async function agendaDocente(
  docenteId: string | null,
  usuarioId: string,
): Promise<ActividadCalendarioDocente[]> {
  const [tareas, reuniones, eventos] = await Promise.all([
    consultar<{
      id: string;
      titulo: string;
      materia: string;
      fecha: string;
      hora: string | null;
      origen: "g360" | "materia";
      unidad_id: string;
    }>(
      `SELECT a.id,
              a.titulo,
              coalesce(mu.nombre, m3.nombre, 'Clase') AS materia,
              to_char(a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS fecha,
              to_char(a.fecha_vencimiento AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS hora,
              CASE WHEN a.materia_360_id IS NOT NULL THEN 'g360' ELSE 'materia' END AS origen,
              coalesce(a.materia_360_id, a.materia_id) AS unidad_id
         FROM asignacion a
         LEFT JOIN materia mu ON mu.id = a.materia_id
         LEFT JOIN materia_360 m3 ON m3.id = a.materia_360_id
        WHERE a.fecha_vencimiento IS NOT NULL
          AND a.fecha_vencimiento BETWEEN (now() - interval '30 days')
                                      AND (now() + interval '90 days')
          AND ($1::uuid IS NULL
               OR mu.profesor_usuario_id = $1
               OR m3.docente_id = $1)
        ORDER BY a.fecha_vencimiento`,
      [docenteId],
    ),
    consultar<{
      id: string;
      titulo: string;
      modalidad: string;
      fecha: string;
      hora: string;
    }>(
      `SELECT DISTINCT r.id,
              r.titulo,
              r.modalidad,
              to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
              to_char(r.hora_inicio, 'HH24:MI') AS hora
         FROM reunion r
         LEFT JOIN reunion_participante rp ON rp.reunion_id = r.id
        WHERE r.estado <> 'cancelada' AND r.tipo <> 'clase'
          AND r.fecha BETWEEN (${SQL_HOY_RD} - interval '30 days')::date
                          AND (${SQL_HOY_RD} + interval '90 days')::date
          AND ($1::uuid IS NULL
               OR r.organizador_usuario_id = $2
               OR rp.usuario_id = $2)
        ORDER BY fecha, hora`,
      [docenteId, usuarioId],
    ),
    consultar<{
      id: string;
      titulo: string;
      ubicacion: string | null;
      tipo: string;
      fecha: string;
      hora: string | null;
    }>(
      `SELECT id,
              titulo,
              ubicacion,
              tipo,
              to_char(fecha, 'YYYY-MM-DD') AS fecha,
              hora_inicio AS hora
         FROM evento
        WHERE estado <> 'cancelado'
          AND fecha BETWEEN (${SQL_HOY_RD} - interval '15 days')::date
                        AND (${SQL_HOY_RD} + interval '90 days')::date
        ORDER BY fecha`,
    ),
  ]);

  const lista: ActividadCalendarioDocente[] = [];

  for (const r of reuniones) {
    lista.push({
      id: `reu-${r.id}`,
      categoria: "reunion",
      titulo: r.titulo,
      subtitulo: r.modalidad,
      fecha: r.fecha,
      hora: r.hora,
      href: "/calendario/reuniones",
    });
  }

  for (const t of tareas) {
    lista.push({
      id: `tar-${t.id}`,
      categoria: "tarea",
      titulo: t.titulo,
      subtitulo: t.materia,
      fecha: t.fecha,
      hora: t.hora,
      href:
        t.origen === "g360"
          ? `/portal/profesor/clases/g-${t.unidad_id}`
          : `/portal/profesor/clases/u-${t.unidad_id}`,
    });
  }

  for (const ev of eventos) {
    lista.push({
      id: `ev-${ev.id}`,
      categoria: "evento",
      titulo: ev.titulo,
      subtitulo: ev.ubicacion ?? ev.tipo,
      fecha: ev.fecha,
      hora: ev.hora ? ev.hora.slice(0, 5) : null,
      href: "/calendario",
    });
  }

  return lista;
}


/** Las plantillas de tarea de esta persona (son suyas aunque pueda con todas las clases). */
export type { PlantillaDeTarea };

export async function plantillasDeTarea(usuarioId: string): Promise<PlantillaDeTarea[]> {
  return consultar<PlantillaDeTarea>(
    `SELECT id, titulo, descripcion, puntaje_maximo::float8 AS puntaje, modo_entrega AS "modoEntrega",
            formatos, archivo_ruta IS NOT NULL AS "conArchivo"
       FROM tarea_plantilla WHERE usuario_id = $1 ORDER BY updated_at DESC LIMIT 200`,
    [usuarioId],
  );
}
