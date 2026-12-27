import type { PoolClient } from "pg";

/**
 * Si el año de este período ya tiene su cierre anual. Reabrir uno de sus meses dejaría entrar asientos que el cierre no
 * recogió: el resultado trasladado a patrimonio dejaría de cuadrar con el libro.
 */
export async function esDeEjercicioCerrado(cliente: PoolClient, periodoId: string): Promise<boolean> {
  const { rows } = await cliente.query(
    `SELECT 1
       FROM contabilidad.periodo_contable p
       JOIN contabilidad.cierre_anual c ON c.ejercicio = p.anio AND c.reabierto_en IS NULL
      WHERE p.id = $1`,
    [periodoId],
  );
  return rows.length > 0;
}
