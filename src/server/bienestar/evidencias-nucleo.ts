import { enTransaccion } from "@/lib/db";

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
