import type { PoolClient } from "pg";

/**
 * Cuándo entró a la Academia de Liderazgo. Vive en el historial de etapas y no en `estudiante.fecha_ingreso`, porque al
 * activarlo esa fecha pasa a ser la de la universidad: sin esto, sus faltas de esos meses desaparecían.
 * `e` es una columna o un parámetro de la consulta, no un valor.
 */
export const sqlEntradaAcademia = (e: string) =>
  `(SELECT min(ac.fecha_efectiva) FROM estudiante_etapa ac WHERE ac.estudiante_id = ${e} AND ac.estado_nuevo = 'academia_liderazgo')`;

/**
 * Antes de sacarlo de la Academia: si el historial no tiene la fecha de entrada, se toma de la ficha, que está por cambiar.
 * Nunca queda después de `salida`: con el orden invertido seguiría contando como si estuviera en la Academia.
 */
export async function conservarEntradaAcademia(cliente: Pick<PoolClient, "query">, estudianteId: string, salida: string): Promise<void> {
  const DIA = `least(coalesce(e.fecha_ingreso, (e.created_at AT TIME ZONE 'America/Santo_Domingo')::date), $2::date)`;

  await cliente.query(
    `UPDATE estudiante_etapa t SET fecha_efectiva = least(coalesce(t.fecha_efectiva, ${DIA}), $2::date)
       FROM estudiante e
      WHERE e.id = $1 AND t.estudiante_id = e.id AND t.estado_nuevo = 'academia_liderazgo' AND (t.fecha_efectiva IS NULL OR t.fecha_efectiva > $2::date)`,
    [estudianteId, salida],
  );
  await cliente.query(
    `INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, motivo, fecha_efectiva)
     SELECT e.id, NULL, 'academia_liderazgo', 'Entrada a la Academia, según su fecha de ingreso', ${DIA}
       FROM estudiante e
      WHERE e.id = $1 AND NOT EXISTS (SELECT 1 FROM estudiante_etapa t WHERE t.estudiante_id = e.id AND t.estado_nuevo = 'academia_liderazgo')`,
    [estudianteId, salida],
  );
}
