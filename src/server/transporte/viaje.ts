import { enTransaccion } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/transporte";

/**
 * Abre el viaje de hoy, o devuelve el que ya estaba: en curso, o terminado por error. `nuevo` dice si hay que avisar a
 * los estudiantes. Aparte de las acciones para poder probarlo contra la base (`scripts/probar-viaje-chofer-bd.ts`).
 */
export async function abrirViaje(
  choferId: string,
  datos: { horarioId: string; lat?: number; lng?: number; odometro?: number | null },
): Promise<{ id: string; horario_id: string; nuevo: boolean }> {
  return enTransaccion(async (cliente) => {
    // Dos toques seguidos con mala señal no pueden abrir dos viajes.
    await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('viaje:' || $1))`, [choferId]);
    const existente = await cliente.query<{ id: string; horario_id: string }>(
      `SELECT id, horario_id FROM transporte_viaje
        WHERE chofer_id = $1 AND fecha = ${SQL_HOY_RD} AND estado = 'en_curso'
        LIMIT 1`,
      [choferId],
    );

    if (existente.rows[0]?.id) return { ...existente.rows[0], nuevo: false };

    // Terminado por error: se retoma el mismo viaje, sin duplicarlo ni avisar otra vez a los estudiantes.
    const retomado = await cliente.query<{ id: string; horario_id: string }>(
      `UPDATE transporte_viaje
          SET estado = 'en_curso', finalizado_en = NULL, actualizado_en = now()
        WHERE id = (SELECT id FROM transporte_viaje
                     WHERE chofer_id = $1 AND horario_id = $2 AND fecha = ${SQL_HOY_RD} AND estado = 'completado'
                     ORDER BY finalizado_en DESC LIMIT 1)
        RETURNING id, horario_id`,
      [choferId, datos.horarioId],
    );

    if (retomado.rows[0]) return { ...retomado.rows[0], nuevo: false };

    const res = await cliente.query<{ id: string; horario_id: string }>(
      `INSERT INTO transporte_viaje
         (horario_id, chofer_id, fecha, estado, lat_actual, lng_actual, iniciado_en, odometro_inicio)
       VALUES ($1, $2, ${SQL_HOY_RD}, 'en_curso', $3, $4, now(), $5)
       RETURNING id, horario_id`,
      [datos.horarioId, choferId, datos.lat ?? null, datos.lng ?? null, datos.odometro ?? null],
    );

    return { ...res.rows[0], nuevo: true };
  });
}
