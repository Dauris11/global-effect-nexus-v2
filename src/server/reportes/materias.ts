import { consultar, consultarUna } from "@/lib/db";
import { NOTA_APROBADA } from "@/lib/notas";
import { usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";

/**
 * Reporte por materia y período (universitarias y Global Effect 360 juntas).
 *
 * Sale de las INSCRIPCIONES y las SESIONES, que guardan cada una su período: cambiar el período de una materia no
 * borra nada, lo ya cursado queda como historial de su período (decisión del 12 dic 2026).
 *
 * Quién ve qué: con `expedientes.leer` (administración) todas las materias; un docente solo las suyas, porque
 * aquí van las notas de cada estudiante y no tiene por qué ver las de las clases de otros.
 */

export type OrigenReporte = "universidad" | "g360";

export type FilaMateriaPeriodo = {
  origen: OrigenReporte;
  materiaId: string;
  materia: string;
  docente: string | null;
  periodoId: string;
  periodo: string;
  inscritos: number;
  retirados: number;
  conNota: number;
  promedio: number | null;
  aprobados: number;
  reprobados: number;
  sesiones: number;
  /** Presentes (a tiempo o tarde) sobre las marcas puestas, 0–100; null sin marcas. */
  asistencia: number | null;
};

/** El docente cuyas materias se limitan, o null si la persona ve todas. */
export function docenteDelReporte(usuario: UsuarioConPermisos & { id: string }): string | null {
  return usuarioTienePermiso(usuario, "expedientes.leer") ? null : usuario.id;
}

// Las dos familias de clases con las mismas columnas. `prematriculada` en 360 aún no es estar en la clase.
const BASE = `
  SELECT 'universidad'::text AS origen, m.id AS materia_id, m.nombre AS materia, m.profesor_usuario_id AS docente_id,
         coalesce(u.nombre, m.profesor_nombre) AS docente, i.periodo_id, i.id AS inscripcion_id, e.nombre AS estudiante,
         i.estado, i.nota_final AS nota
    FROM inscripcion i JOIN materia m ON m.id = i.materia_id JOIN estudiante e ON e.id = i.estudiante_id
    LEFT JOIN usuario u ON u.id = m.profesor_usuario_id
  UNION ALL
  SELECT 'g360', m.id, m.nombre, m.docente_id, u.nombre, i.periodo_id, i.id, e.nombre, i.estado, i.nota
    FROM inscripcion_360 i JOIN materia_360 m ON m.id = i.materia_id JOIN estudiante e ON e.id = i.estudiante_id
    LEFT JOIN usuario u ON u.id = m.docente_id
   WHERE i.estado <> 'prematriculada'`;

const SESIONES = `
  SELECT 'universidad'::text AS origen, s.id, s.materia_id, s.periodo_id, s.fecha FROM sesion_materia s
  UNION ALL
  SELECT 'g360', s.id, s.materia_360_id, s.periodo_id, s.fecha FROM sesion_360 s`;

const MARCAS = `
  SELECT 'universidad'::text AS origen, a.sesion_id, a.inscripcion_id, a.presente, a.tarde FROM asistencia_materia a
  UNION ALL
  SELECT 'g360', a.sesion_id, a.inscripcion_id, a.presente, a.tarde FROM asistencia_360 a`;

export async function materiasPorPeriodo({
  periodoId,
  docenteId,
}: {
  periodoId: string | null;
  docenteId: string | null;
}): Promise<FilaMateriaPeriodo[]> {
  return consultar<FilaMateriaPeriodo>(
    `WITH base AS (${BASE}),
          ses AS (${SESIONES}),
          mar AS (${MARCAS}),
          asis AS (
            SELECT s.origen, s.materia_id, s.periodo_id, count(DISTINCT s.id)::int AS sesiones,
                   count(mar.inscripcion_id)::int AS marcas, count(mar.inscripcion_id) FILTER (WHERE mar.presente)::int AS presentes
              FROM ses s LEFT JOIN mar ON mar.origen = s.origen AND mar.sesion_id = s.id
             GROUP BY 1, 2, 3)
     SELECT b.origen, b.materia_id AS "materiaId", b.materia, b.docente, b.periodo_id AS "periodoId", p.nombre AS periodo,
            count(*) FILTER (WHERE b.estado <> 'retirada')::int AS inscritos,
            count(*) FILTER (WHERE b.estado = 'retirada')::int AS retirados,
            count(b.nota)::int AS "conNota",
            round(avg(b.nota), 1)::float AS promedio,
            count(*) FILTER (WHERE b.nota >= $3)::int AS aprobados,
            count(*) FILTER (WHERE b.nota < $3)::int AS reprobados,
            coalesce(max(a.sesiones), 0)::int AS sesiones,
            CASE WHEN max(a.marcas) > 0 THEN round(100.0 * max(a.presentes) / max(a.marcas))::int END AS asistencia
       FROM base b
       JOIN periodo p ON p.id = b.periodo_id
       LEFT JOIN asis a ON a.origen = b.origen AND a.materia_id = b.materia_id AND a.periodo_id = b.periodo_id
      WHERE ($1::uuid IS NULL OR b.periodo_id = $1)
        AND ($2::uuid IS NULL OR b.docente_id = $2)
      GROUP BY b.origen, b.materia_id, b.materia, b.docente, b.periodo_id, p.nombre, p.fecha_inicio
      ORDER BY p.fecha_inicio DESC, b.materia`,
    [periodoId, docenteId, NOTA_APROBADA],
  );
}

export type MarcaReporte = "presente" | "tarde" | "ausente" | null;

export type DetalleMateriaPeriodo = {
  origen: OrigenReporte;
  materia: string;
  docente: string | null;
  periodo: string;
  sesiones: { id: string; fecha: string }[];
  estudiantes: {
    inscripcionId: string;
    nombre: string;
    estado: string;
    nota: number | null;
    presentes: number;
    tardes: number;
    ausencias: number;
    asistencia: number | null;
    /** Una marca por sesión, en el orden de `sesiones`; null = no se marcó. */
    marcas: MarcaReporte[];
  }[];
};

/** Lista de una materia en un período: cada estudiante con su nota y su marca de cada día de clase. */
export async function detalleMateriaPeriodo(
  origen: OrigenReporte,
  materiaId: string,
  periodoId: string,
  docenteId: string | null,
): Promise<DetalleMateriaPeriodo | null> {
  const cabecera = await consultarUna<{ materia: string; docente: string | null; periodo: string }>(
    origen === "g360"
      ? `SELECT m.nombre AS materia, u.nombre AS docente, p.nombre AS periodo
           FROM materia_360 m JOIN periodo p ON p.id = $2 LEFT JOIN usuario u ON u.id = m.docente_id
          WHERE m.id = $1 AND ($3::uuid IS NULL OR m.docente_id = $3)`
      : `SELECT m.nombre AS materia, coalesce(u.nombre, m.profesor_nombre) AS docente, p.nombre AS periodo
           FROM materia m JOIN periodo p ON p.id = $2 LEFT JOIN usuario u ON u.id = m.profesor_usuario_id
          WHERE m.id = $1 AND ($3::uuid IS NULL OR m.profesor_usuario_id = $3)`,
    [materiaId, periodoId, docenteId],
  );

  if (!cabecera) return null;

  const [sesiones, filas, marcas] = await Promise.all([
    consultar<{ id: string; fecha: string }>(
      `SELECT id, fecha::text AS fecha FROM (${SESIONES}) s WHERE origen = $1 AND materia_id = $2 AND periodo_id = $3 ORDER BY fecha`,
      [origen, materiaId, periodoId],
    ),
    consultar<{ inscripcionId: string; nombre: string; estado: string; nota: number | null }>(
      `SELECT inscripcion_id AS "inscripcionId", estudiante AS nombre, estado, nota::float AS nota
         FROM (${BASE}) b WHERE origen = $1 AND materia_id = $2 AND periodo_id = $3
        ORDER BY (estado = 'retirada'), estudiante`,
      [origen, materiaId, periodoId],
    ),
    consultar<{ sesion_id: string; inscripcion_id: string; presente: boolean; tarde: boolean }>(
      `SELECT mar.sesion_id, mar.inscripcion_id, mar.presente, mar.tarde
         FROM (${MARCAS}) mar JOIN (${SESIONES}) s ON s.origen = mar.origen AND s.id = mar.sesion_id
        WHERE mar.origen = $1 AND s.materia_id = $2 AND s.periodo_id = $3`,
      [origen, materiaId, periodoId],
    ),
  ]);

  const porClave = new Map(marcas.map((m) => [`${m.inscripcion_id}:${m.sesion_id}`, m]));

  const estudiantes = filas.map((f) => {
    const suyas: MarcaReporte[] = sesiones.map((s) => {
      const m = porClave.get(`${f.inscripcionId}:${s.id}`);

      return !m ? null : !m.presente ? "ausente" : m.tarde ? "tarde" : "presente";
    });
    const presentes = suyas.filter((m) => m === "presente").length;
    const tardes = suyas.filter((m) => m === "tarde").length;
    const ausencias = suyas.filter((m) => m === "ausente").length;
    const marcadas = presentes + tardes + ausencias;

    return {
      ...f,
      presentes,
      tardes,
      ausencias,
      asistencia: marcadas ? Math.round((100 * (presentes + tardes)) / marcadas) : null,
      marcas: suyas,
    };
  });

  return { origen, ...cabecera, sesiones, estudiantes };
}
