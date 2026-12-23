import type { PoolClient } from "pg";

import { consultar, consultarUna } from "@/lib/db";
import type { OrigenClase } from "@/lib/clases";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { DIAS_GRABACION } from "@/lib/reuniones";

/** La clase en línea que se está dando AHORA (la de hoy, en curso), o `null`. */
export async function claseEnVivo(origen: OrigenClase, claseId: string): Promise<string | null> {
  const fila = await consultarUna<{ id: string }>(
    `SELECT id FROM reunion WHERE tipo = 'clase' AND clase_origen = $1 AND clase_id = $2 AND fecha = ${SQL_HOY_RD} AND estado = 'en_curso'`,
    [origen, claseId],
  );

  return fila?.id ?? null;
}

/**
 * Abre (o reabre) la clase de hoy y convoca a los inscritos. Reabrir la misma, en vez de crear otra, junta los minutos
 * de quien entró antes y después de un corte.
 */
export async function abrirClase(
  cliente: PoolClient,
  c: { origen: OrigenClase; id: string; periodoId: string; nombre: string; docenteId: string },
): Promise<{ id: string; nueva: boolean }> {
  const { rows } = await cliente.query<{ id: string; nueva: boolean }>(
    `INSERT INTO reunion (titulo, tipo, modalidad, plataforma, fecha, hora_inicio, hora_fin, organizador_usuario_id, estado, clase_origen, clase_id, clase_periodo_id)
     SELECT $1, 'clase', 'virtual', 'nativa', a::date, a::time, CASE WHEN a::time < '21:59' THEN a::time + interval '2 hours' ELSE '23:59:59'::time END,
            $2, 'en_curso', $3, $4, $5
       FROM (SELECT date_trunc('minute', now() AT TIME ZONE 'America/Santo_Domingo') AS a) x
     ON CONFLICT (clase_origen, clase_id, fecha) WHERE tipo = 'clase'
     DO UPDATE SET estado = 'en_curso', organizador_usuario_id = EXCLUDED.organizador_usuario_id, hora_fin = greatest(reunion.hora_fin, EXCLUDED.hora_fin), actualizado_en = now()
     RETURNING id, (xmax = 0) AS nueva`,
    [c.nombre, c.docenteId, c.origen, c.id, c.periodoId],
  );
  const { id, nueva } = rows[0];

  await cliente.query(
    `INSERT INTO reunion_participante (reunion_id, usuario_id, rol_en_reunion, asistencia) VALUES ($1, $2, 'anfitrion', 'confirmada') ON CONFLICT DO NOTHING`,
    [id, c.docenteId],
  );
  await cliente.query(
    `INSERT INTO reunion_participante (reunion_id, estudiante_id, rol_en_reunion, asistencia)
     SELECT $1, i.estudiante_id, 'participante', 'pendiente' FROM ${c.origen === "g360" ? "inscripcion_360" : "inscripcion"} i
      WHERE i.materia_id = $2 AND i.periodo_id = $3 AND i.estado <> 'retirada'
     ON CONFLICT DO NOTHING`,
    [id, c.id, c.periodoId],
  );

  return { id, nueva };
}

/**
 * Lleva la lista de la sala a la asistencia de la clase: presente, tarde (entró pasados 15 minutos) o ausente. Lo que
 * el docente marcó a mano en la clase no se toca. Fuera del período no se anota, igual que al pasar lista a mano.
 */
export async function asistenciaAClase(cliente: PoolClient, reunionId: string): Promise<void> {
  const { rows } = await cliente.query<{ origen: OrigenClase | null; clase: string; periodo: string; fecha: string; organizador: string }>(
    `SELECT r.clase_origen AS origen, r.clase_id AS clase, r.clase_periodo_id AS periodo, r.fecha::text AS fecha, r.organizador_usuario_id AS organizador
       FROM reunion r JOIN periodo p ON p.id = r.clase_periodo_id AND r.fecha BETWEEN p.fecha_inicio AND p.fecha_fin
      WHERE r.id = $1 AND r.tipo = 'clase'
        AND EXISTS (SELECT 1 FROM reunion_participante rp WHERE rp.reunion_id = r.id AND rp.estudiante_id IS NOT NULL AND rp.asistencia IN ('asistio', 'ausente', 'justificada'))`,
    [reunionId],
  );
  const r = rows[0];

  if (!r?.origen) return;
  const g = r.origen === "g360";
  const tabla = {
    sesion: g ? "sesion_360" : "sesion_materia",
    columna: g ? "materia_360_id" : "materia_id",
    asistencia: g ? "asistencia_360" : "asistencia_materia",
  };
  const { rows: sesiones } = await cliente.query<{ id: string }>(
    `INSERT INTO ${tabla.sesion} (${tabla.columna}, periodo_id, fecha, creado_por) VALUES ($1, $2, $3::date, $4)
     ON CONFLICT (${tabla.columna}, periodo_id, fecha) DO UPDATE SET fecha = EXCLUDED.fecha RETURNING id`,
    [r.clase, r.periodo, r.fecha, r.organizador],
  );

  await cliente.query(
    `INSERT INTO ${tabla.asistencia} AS a (sesion_id, inscripcion_id, presente, tarde, marcado_por, marcado_en, desde_sala)
     SELECT $1, i.id, rp.asistencia = 'asistio',
            rp.asistencia = 'asistio' AND coalesce(p.entro_en > ((re.fecha + re.hora_inicio) AT TIME ZONE 'America/Santo_Domingo') + interval '15 minutes', false),
            $3, now(), true
       FROM reunion re
       JOIN reunion_participante rp ON rp.reunion_id = re.id AND rp.asistencia IN ('asistio', 'ausente', 'justificada')
       JOIN ${g ? "inscripcion_360" : "inscripcion"} i ON i.estudiante_id = rp.estudiante_id AND i.materia_id = re.clase_id AND i.periodo_id = re.clase_periodo_id AND i.estado <> 'retirada'
       LEFT JOIN estudiante e ON e.id = rp.estudiante_id
       LEFT JOIN v_reunion_presencia p ON p.reunion_id = re.id AND p.usuario_id = e.usuario_id
      WHERE re.id = $2
     ON CONFLICT (sesion_id, inscripcion_id) DO UPDATE
       SET presente = EXCLUDED.presente, tarde = EXCLUDED.tarde, marcado_por = EXCLUDED.marcado_por, marcado_en = now()
     WHERE a.desde_sala`,
    [sesiones[0].id, reunionId, r.organizador],
  );
}

/** Las últimas clases en línea terminadas. Con `usuarioId`, solo a las que esa persona estuvo convocada (el acta exige lo mismo). */
export async function clasesEnLineaDadas(origen: OrigenClase, claseId: string, usuarioId: string | null): Promise<{ id: string; fecha: string; hora: string; grabaciones: number }[]> {
  return consultar(
    `SELECT r.id, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, to_char(r.hora_inicio, 'HH24:MI') AS hora,
            (SELECT count(*)::int FROM reunion_grabacion g
              WHERE g.reunion_id = r.id AND g.borrada_en IS NULL AND g.partes > 0 AND g.iniciada_en > now() - make_interval(days => $4)) AS grabaciones
       FROM reunion r
      WHERE r.tipo = 'clase' AND r.clase_origen = $1 AND r.clase_id = $2 AND r.estado = 'realizada'
        AND ($3::uuid IS NULL OR r.organizador_usuario_id = $3 OR EXISTS (
              SELECT 1 FROM reunion_participante rp LEFT JOIN estudiante e ON e.id = rp.estudiante_id
               WHERE rp.reunion_id = r.id AND coalesce(rp.usuario_id, e.usuario_id) = $3))
      ORDER BY r.fecha DESC LIMIT 10`,
    [origen, claseId, usuarioId, DIAS_GRABACION],
  );
}
