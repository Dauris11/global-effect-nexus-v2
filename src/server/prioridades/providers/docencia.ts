import { consultar } from "@/lib/db";
import { claveDeClase, type OrigenClase } from "@/lib/clases";
import { entregasDelDocente } from "@/server/profesor/consultas";

import { diaComoFecha, type ItemCrudo, type Proveedor } from "../tipos";

/** Las notas finales se avisan desde una semana antes de que cierre el período: antes no hay nota que poner. */
const DIAS_ANTES_DEL_CIERRE = 7;

type ClaseConAviso = { origen: OrigenClase; id: string; nombre: string; periodo_id: string; periodo: string; dia: string; n: number };

/** Clases del docente con inscritos que siguen sin nota y cuyo período ya cerró o está por cerrar. */
const sinNotaFinal = (docenteId: string, hoy: string) =>
  consultar<ClaseConAviso>(
    `SELECT c.origen, c.id, c.nombre, p.id AS periodo_id, p.nombre AS periodo, p.fecha_fin::text AS dia, count(*)::int AS n
       FROM (
         SELECT 'g360' AS origen, m.id, m.nombre, i.periodo_id
           FROM inscripcion_360 i JOIN materia_360 m ON m.id = i.materia_id
          WHERE m.docente_id = $1 AND i.estado = 'cursando' AND i.nota IS NULL
         UNION ALL
         SELECT 'universidad', m.id, m.nombre, i.periodo_id
           FROM inscripcion i JOIN materia m ON m.id = i.materia_id
          WHERE m.profesor_usuario_id = $1 AND i.estado = 'activa' AND i.nota_final IS NULL
       ) c
       JOIN periodo p ON p.id = c.periodo_id
      WHERE NOT p.no_se_dara AND p.fecha_fin <= $2::date + ${DIAS_ANTES_DEL_CIERRE}
      GROUP BY c.origen, c.id, c.nombre, p.id
      ORDER BY p.fecha_fin, c.nombre`,
    [docenteId, hoy],
  );

/** Clases con sesión hoy y al menos un inscrito sin marcar. */
const sinAsistenciaHoy = (docenteId: string, hoy: string) =>
  consultar<ClaseConAviso>(
    `SELECT 'g360' AS origen, m.id, m.nombre, s.periodo_id, '' AS periodo, s.fecha::text AS dia, count(*)::int AS n
       FROM sesion_360 s
       JOIN materia_360 m ON m.id = s.materia_360_id
       JOIN inscripcion_360 i ON i.materia_id = m.id AND i.periodo_id = s.periodo_id AND i.estado <> 'retirada'
       LEFT JOIN asistencia_360 a ON a.sesion_id = s.id AND a.inscripcion_id = i.id
      WHERE m.docente_id = $1 AND s.fecha = $2::date AND a.sesion_id IS NULL
      GROUP BY m.id, m.nombre, s.periodo_id, s.fecha
     UNION ALL
     SELECT 'universidad', m.id, m.nombre, s.periodo_id, '', s.fecha::text, count(*)::int
       FROM sesion_materia s
       JOIN materia m ON m.id = s.materia_id
       JOIN inscripcion i ON i.materia_id = m.id AND i.periodo_id = s.periodo_id AND i.estado <> 'retirada'
       LEFT JOIN asistencia_materia a ON a.sesion_id = s.id AND a.inscripcion_id = i.id
      WHERE m.profesor_usuario_id = $1 AND s.fecha = $2::date AND a.sesion_id IS NULL
      GROUP BY m.id, m.nombre, s.periodo_id, s.fecha
      ORDER BY 3`,
    [docenteId, hoy],
  );

/**
 * Docencia: las entregas sin nota, agrupadas por tarea («Calificar 5 entregas de X»), la asistencia de hoy y las
 * notas finales del período que cierra. Solo las clases de ESTA persona: la coordinación académica tiene su propia
 * lista en «Por calificar».
 */
export const proveedorDocencia: Proveedor = {
  nombre: "docencia",
  tipos: ["entrega_por_calificar", "asistencia_hoy", "nota_final_pendiente"],
  async getItems({ userId, hoy }) {
    const [filas, asistencias, finales] = await Promise.all([
      entregasDelDocente(userId),
      sinAsistenciaHoy(userId, hoy),
      sinNotaFinal(userId, hoy),
    ]);
    const porTarea = new Map<string, { titulo: string; unidad: string; n: number; masVieja: Date | null }>();

    for (const f of filas) {
      if (f.estado === "calificado") continue;
      const g = porTarea.get(f.asignacion_id) ?? { titulo: f.asignacion, unidad: f.unidad, n: 0, masVieja: null };
      g.n += 1;
      if (f.fecha_entrega && (!g.masVieja || f.fecha_entrega < g.masVieja)) g.masVieja = f.fecha_entrega;
      porTarea.set(f.asignacion_id, g);
    }

    return [
      ...[...porTarea.entries()].map(([id, g]): ItemCrudo => ({
        id: `entrega_por_calificar:${id}`,
        tipo: "entrega_por_calificar",
        titulo: `Calificar ${g.n} ${g.n === 1 ? "entrega" : "entregas"} de «${g.titulo}»`,
        contexto: g.unidad,
        modulo: "docencia",
        href: `/portal/profesor/por-calificar?tarea=${id}`,
        cantidad: g.n,
        grupoClave: g.unidad,
        contextoGrupo: g.unidad,
        creadoEn: g.masVieja ?? undefined,
        bloquea: true,
        responsableId: userId,
        accion: { label: "Calificar", kind: "link" },
      })),
      ...asistencias.map((c): ItemCrudo => ({
        // Con el día: posponer la lista de hoy no puede callar la de la próxima clase.
        id: `asistencia_hoy:${c.id}:${c.dia}`,
        tipo: "asistencia_hoy",
        titulo: `Pasar asistencia de ${c.nombre}`,
        contexto: `${c.n} sin marcar`,
        modulo: "docencia",
        href: `/portal/profesor/clases/${claveDeClase(c.origen, c.id)}?tab=attendance`,
        venceEn: diaComoFecha(c.dia),
        contextoGrupo: c.nombre,
        responsableId: userId,
        accion: { label: "Pasar asistencia", kind: "link" },
      })),
      ...finales.map((c): ItemCrudo => ({
        id: `nota_final_pendiente:${c.id}:${c.periodo_id}`,
        tipo: "nota_final_pendiente",
        titulo: `Poner la nota final de ${c.nombre}`,
        contexto: `${c.n} ${c.n === 1 ? "estudiante" : "estudiantes"} sin nota · ${c.periodo}`,
        modulo: "docencia",
        href: `/portal/profesor/clases/${claveDeClase(c.origen, c.id)}?tab=finals`,
        venceEn: diaComoFecha(c.dia),
        contextoGrupo: c.nombre,
        responsableId: userId,
        accion: { label: "Poner notas", kind: "link" },
      })),
    ];
  },
};
