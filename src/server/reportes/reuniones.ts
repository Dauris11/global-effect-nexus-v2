import { consultar } from "@/lib/db";

/** Reportes › Reuniones: solo las que ya pasaron, para que una reunión de mañana no cuente como ausencia. Las clases van en su propio reporte. */
const YA_PASO = `r.tipo <> 'clase' AND r.estado <> 'cancelada' AND to_char(r.fecha, 'YYYY-MM') = $1
  AND ((r.fecha + r.hora_fin) AT TIME ZONE 'America/Santo_Domingo') < now()`;

export type FilaReunionReporte = { id: string; titulo: string; fecha: string; convocados: number; asistieron: number; ausentes: number; justificados: number; sin_marcar: number; minutos: number; abre: boolean };

/** `abre`: si esta persona puede abrir el acta, con la regla de `reunionDeSala`. `gestionaTodas` = `reuniones.gestionar` y `reuniones.ver_todas`. */
export async function asistenciaPorReunion(mes: string, usuarioId: string, gestionaTodas: boolean): Promise<FilaReunionReporte[]> {
  return consultar<FilaReunionReporte>(
    `SELECT r.id, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha, count(rp.id)::int AS convocados,
            ($3::boolean OR r.organizador_usuario_id = $2 OR EXISTS (
              SELECT 1 FROM reunion_participante x LEFT JOIN estudiante xe ON xe.id = x.estudiante_id
               WHERE x.reunion_id = r.id AND coalesce(x.usuario_id, xe.usuario_id) = $2)) AS abre,
            count(*) FILTER (WHERE rp.asistencia = 'asistio')::int AS asistieron,
            count(*) FILTER (WHERE rp.asistencia = 'ausente')::int AS ausentes,
            count(*) FILTER (WHERE rp.asistencia = 'justificada')::int AS justificados,
            count(*) FILTER (WHERE rp.asistencia IN ('pendiente', 'confirmada'))::int AS sin_marcar,
            coalesce((SELECT round(avg(p.segundos) / 60)::int FROM v_reunion_presencia p WHERE p.reunion_id = r.id), 0) AS minutos
       FROM reunion r LEFT JOIN reunion_participante rp ON rp.reunion_id = r.id
      WHERE ${YA_PASO}
      GROUP BY r.id ORDER BY r.fecha DESC, r.hora_inicio DESC`,
    [mes, usuarioId, gestionaTodas],
  );
}

export type FilaPersonaReporte = { nombre: string; convocada: number; asistio: number; ausente: number; justificada: number; minutos: number };

/** Una misma persona puede venir como cuenta o como ficha de estudiante: se junta por su cuenta cuando la tiene. */
export async function asistenciaPorPersona(mes: string): Promise<FilaPersonaReporte[]> {
  return consultar<FilaPersonaReporte>(
    `SELECT max(coalesce(e.nombre, u.nombre, '')) AS nombre, count(*)::int AS convocada,
            count(*) FILTER (WHERE rp.asistencia = 'asistio')::int AS asistio,
            count(*) FILTER (WHERE rp.asistencia = 'ausente')::int AS ausente,
            count(*) FILTER (WHERE rp.asistencia = 'justificada')::int AS justificada,
            round(coalesce(sum(p.segundos), 0) / 60.0)::int AS minutos
       FROM reunion r
       JOIN reunion_participante rp ON rp.reunion_id = r.id
       LEFT JOIN estudiante e ON e.id = rp.estudiante_id
       LEFT JOIN usuario u ON u.id = rp.usuario_id
       LEFT JOIN v_reunion_presencia p ON p.reunion_id = r.id AND p.usuario_id = coalesce(rp.usuario_id, e.usuario_id)
      WHERE ${YA_PASO}
      GROUP BY coalesce(rp.usuario_id, e.usuario_id, rp.estudiante_id) ORDER BY 1`,
    [mes],
  );
}
