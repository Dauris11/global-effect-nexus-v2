import { consultar } from "@/lib/db";
import type { NivelEntrevista } from "@/lib/reclutamiento";
import { urlDeAvatar } from "@/lib/supabase/almacen";

/**
 * Seguimiento de los profesores de Habitudes con lo que el portal ya guarda: sus liceos, sus visitas, su precalificación
 * y los estudiantes que trajo. Sin sesión: quien llama ya comprobó `puedeSeguirProfesores`.
 */

/** El liceo de `estudiante e`: el de su ficha o, en las anteriores, aquel donde estaba inscrito. Subconsulta y no JOIN: no repite filas. */
export const SQL_LICEO_DE_ESTUDIANTE = `coalesce(e.liceo_id, (SELECT le.liceo_id FROM habitudes_liceo_estudiante le WHERE le.estudiante_id = e.id AND le.activo LIMIT 1))`;

/** «En proceso»: quien está entrando y todavía no es becado. La misma cuenta en Expedientes, Resumen y Profesores. */
export const SQL_EN_PROCESO = `('entrevistado', 'reclutado', 'postulado', 'academia_liderazgo')`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ProfesorHabitudes = {
  id: string;
  nombre: string;
  email: string;
  foto: string | null;
  activo: boolean;
  liceos: { id: string; nombre: string }[];
  /** En precalificación sin decidir, y ya aprobados que esperan su entrevista. Solo cuántos: lo no aprobado se borra. */
  precalificacion: number;
  por_entrevistar: number;
  estudiantes: number;
  en_proceso: number;
  becados: number;
  visitas_mes: number;
  ultima_visita: string | null;
};

/** El rol, o quien lo ejerce sin tenerlo: con el permiso a título personal, un liceo asignado o estudiantes suyos. Los inactivos también: sus estudiantes siguen. */
export const SQL_ES_PROFESOR = `(r.nombre = 'habitudes'
        OR EXISTS (SELECT 1 FROM usuario_permiso up JOIN permiso pe ON pe.id = up.permiso_id WHERE up.usuario_id = u.id AND up.concedido AND pe.codigo = 'expedientes.postular')
        OR EXISTS (SELECT 1 FROM habitudes_liceo_profesor lp WHERE lp.profesor_id = u.id AND lp.activo)
        OR EXISTS (SELECT 1 FROM estudiante e WHERE e.reclutado_por = u.id AND e.tipo = 'becado'))`;

export async function profesoresHabitudes(id: string | null = null): Promise<ProfesorHabitudes[]> {
  if (id !== null && !UUID.test(id)) return [];

  const filas = await consultar<ProfesorHabitudes>(
    `SELECT u.id, u.nombre, u.email::text AS email, u.foto_url AS foto, u.activo,
            coalesce((SELECT jsonb_agg(DISTINCT jsonb_build_object('id', l.id, 'nombre', l.nombre))
                        FROM habitudes_liceo_profesor lp JOIN habitudes_liceo l ON l.id = lp.liceo_id AND l.activo
                       WHERE lp.profesor_id = u.id AND lp.activo), '[]'::jsonb) AS liceos,
            p.precalificacion, p.por_entrevistar, s.estudiantes, s.en_proceso, s.becados, v.visitas_mes, v.ultima_visita
       FROM usuario u
       JOIN rol r ON r.id = u.rol_id
       CROSS JOIN LATERAL (SELECT count(*) FILTER (WHERE estado <> 'aprobado')::int AS precalificacion, count(*) FILTER (WHERE estado = 'aprobado')::int AS por_entrevistar
                             FROM precalificacion WHERE profesor_id = u.id) p
       CROSS JOIN LATERAL (SELECT count(*)::int AS estudiantes,
                                  count(*) FILTER (WHERE estado IN ${SQL_EN_PROCESO})::int AS en_proceso,
                                  count(*) FILTER (WHERE estado = 'activo')::int AS becados
                             FROM estudiante WHERE reclutado_por = u.id AND tipo = 'becado') s
       CROSS JOIN LATERAL (SELECT count(*) FILTER (WHERE date_trunc('month', fecha_visita) = date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date))::int AS visitas_mes,
                                  max(fecha_visita)::text AS ultima_visita
                             FROM habitudes_visita_evidencia WHERE facilitador_id = u.id AND estado <> 'borrador') v
      WHERE ${SQL_ES_PROFESOR} AND ($1::uuid IS NULL OR u.id = $1)
      ORDER BY u.activo DESC, u.nombre`,
    [id],
  );

  return filas.map((f) => ({ ...f, foto: urlDeAvatar(f.foto) }));
}

export type EstudianteDeProfesor = {
  id: string;
  nombre: string;
  foto: string | null;
  estado: string;
  liceo: string | null;
  fecha: string;
  nivel: NivelEntrevista | null;
};

/** Los estudiantes que trajo, en cualquier situación: también quien ya se graduó o se retiró. */
export async function estudiantesDeProfesor(id: string): Promise<EstudianteDeProfesor[]> {
  const filas = await consultar<EstudianteDeProfesor>(
    `SELECT e.id, e.nombre, e.foto_url AS foto, e.estado::text AS estado, l.nombre AS liceo,
            to_char(e.created_at AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD') AS fecha, o.nivel
       FROM estudiante e
       LEFT JOIN habitudes_liceo l ON l.id = ${SQL_LICEO_DE_ESTUDIANTE}
       LEFT JOIN perfil_socioeconomico o ON o.estudiante_id = e.id
      WHERE e.reclutado_por = $1 AND e.tipo = 'becado'
      ORDER BY e.estado, e.created_at DESC`,
    [id],
  );

  return filas.map((f) => ({ ...f, foto: urlDeAvatar(f.foto) }));
}

export type VisitaDeProfesor = { id: string; fecha: string; liceo: string; tema: string; estudiantes: number; fotos: number; en_liceo: boolean | null; distancia_m: number | null };

export async function visitasDeProfesor(id: string): Promise<VisitaDeProfesor[]> {
  return consultar<VisitaDeProfesor>(
    `SELECT v.id, v.fecha_visita::text AS fecha, l.nombre AS liceo, v.tema_impartido AS tema, v.estudiantes_impactados AS estudiantes,
            coalesce(cardinality(v.fotos_urls), 0)::int AS fotos, v.en_liceo, v.distancia_m
       FROM habitudes_visita_evidencia v JOIN habitudes_liceo l ON l.id = v.liceo_id
      WHERE v.facilitador_id = $1 AND v.estado <> 'borrador'
      ORDER BY v.fecha_visita DESC, v.creado_en DESC LIMIT 8`,
    [id],
  );
}

export async function profesorHabitudes(id: string): Promise<ProfesorHabitudes | null> {
  return UUID.test(id) ? ((await profesoresHabitudes(id))[0] ?? null) : null;
}

/** Para el formulario del expediente: los liceos y profesores activos, más el que ya tenga aunque hoy esté inactivo. */
export async function opcionesDeOrigen(estudianteId: string): Promise<{ liceos: { value: string; label: string }[]; profesores: { value: string; label: string }[] }> {
  const [liceos, profesores] = await Promise.all([
    consultar<{ value: string; label: string }>(
      `SELECT l.id::text AS value, l.nombre AS label FROM habitudes_liceo l
        WHERE l.activo OR l.id = (SELECT ${SQL_LICEO_DE_ESTUDIANTE} FROM estudiante e WHERE e.id = $1) ORDER BY l.nombre`,
      [estudianteId],
    ),
    consultar<{ value: string; label: string }>(
      `SELECT u.id::text AS value, u.nombre AS label FROM usuario u JOIN rol r ON r.id = u.rol_id
        WHERE (u.activo AND ${SQL_ES_PROFESOR}) OR u.id = (SELECT reclutado_por FROM estudiante WHERE id = $1) ORDER BY u.nombre`,
      [estudianteId],
    ),
  ]);

  return { liceos, profesores };
}

/** Para los filtros de Expedientes: quien trajo a alguien, aunque ya no dé clases, y los liceos de donde vinieron. */
export async function origenesDeExpedientes(): Promise<{ profesores: { value: string; label: string }[]; liceos: { value: string; label: string }[] }> {
  const [profesores, liceos] = await Promise.all([
    consultar<{ value: string; label: string }>(
      `SELECT u.id::text AS value, u.nombre AS label FROM usuario u WHERE EXISTS (SELECT 1 FROM estudiante e WHERE e.reclutado_por = u.id AND e.tipo = 'becado') ORDER BY u.nombre`,
    ),
    consultar<{ value: string; label: string }>(
      `SELECT l.id::text AS value, l.nombre AS label FROM habitudes_liceo l WHERE l.id IN (SELECT ${SQL_LICEO_DE_ESTUDIANTE} FROM estudiante e WHERE e.tipo = 'becado') ORDER BY l.nombre`,
    ),
  ]);

  return { profesores, liceos };
}
