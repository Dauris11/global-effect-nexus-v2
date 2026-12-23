import { consultar, enTransaccion } from "@/lib/db";

/**
 * El núcleo de la revisión de una evidencia, sin sesión ni permisos: lo llama la acción de servidor
 * (que sí los comprueba) y la prueba contra la base (`scripts/probar-servicio-evidencia-bd.ts`).
 *
 * Todo en una transacción: el cambio de estado y la marca de la planilla van juntos, o ninguno. El
 * `WHERE estado = 'pendiente'` hace que dos personas revisando a la vez no se pisen: la segunda
 * recibe `null`.
 *
 * Al aprobar, el upsert toca SOLO `hizo_servicio`: escribir las dos columnas como hace
 * `marcarServicio` borraría la asistencia a la reunión ya marcada.
 */
export async function revisarEvidenciaEnBase(
  id: string,
  decision: "aprobada" | "rechazada",
  motivo: string | null,
  revisorId: string,
): Promise<{ estudiante_id: string; mes: string } | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{ estudiante_id: string; mes: string }>(
      `UPDATE evidencia_servicio
          SET estado = $2, motivo = $3, revisado_por = $4, revisado_en = now()
        WHERE id = $1 AND estado = 'pendiente'
        RETURNING estudiante_id, mes`,
      [id, decision, decision === "rechazada" ? motivo : null, revisorId],
    );
    const fila = rows[0];

    if (!fila) return null;

    if (decision === "aprobada") {
      await cliente.query(
        `INSERT INTO registro_servicio (estudiante_id, mes, hizo_servicio)
         VALUES ($1, $2, TRUE)
         ON CONFLICT (estudiante_id, mes) DO UPDATE SET hizo_servicio = TRUE`,
        [fila.estudiante_id, fila.mes],
      );
    }

    return fila;
  });
}

/**
 * Los meses para los que hoy se acepta evidencia: el mes en curso y el anterior SOLO si su última evidencia fue
 * rechazada y sigue sin cumplirse. Sin eso, a quien le rechazan la foto pasado el día 30 no le queda cómo corregirla.
 */
export async function mesesParaSubir(estudianteId: string): Promise<string[]> {
  const filas = await consultar<{ mes: string }>(
    `WITH f AS (SELECT date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo') AS hoy),
          m AS (SELECT to_char(hoy, 'YYYY-MM') AS actual, to_char(hoy - interval '1 month', 'YYYY-MM') AS anterior FROM f)
     SELECT anterior AS mes FROM m
      WHERE (SELECT v.estado FROM evidencia_servicio v WHERE v.estudiante_id = $1 AND v.mes = m.anterior ORDER BY v.creado_en DESC LIMIT 1) = 'rechazada'
        AND NOT EXISTS (SELECT 1 FROM registro_servicio r WHERE r.estudiante_id = $1 AND r.mes = m.anterior AND r.hizo_servicio)
        AND NOT EXISTS (SELECT 1 FROM excusa_mensual x WHERE x.estudiante_id = $1 AND x.mes = m.anterior AND x.tipo = 'servicio' AND x.estado = 'aprobada')
     UNION ALL SELECT actual FROM m`,
    [estudianteId],
  );

  return filas.map((f) => f.mes);
}
