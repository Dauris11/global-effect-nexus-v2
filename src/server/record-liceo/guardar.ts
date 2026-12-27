import type { PoolClient } from "pg";

import { promediosDelRecord, type GradoLiceo, type PromediosRecord } from "@/lib/record-liceo";

/**
 * Escribe un récord YA validado (`validarRecord`) como confirmado, en la transacción de quien llama: lo usan el
 * expediente y la entrevista que hereda el récord de la precalificación. Los promedios SIEMPRE se recalculan aquí.
 */
export async function escribirRecordConfirmado(
  c: PoolClient,
  estudianteId: string,
  usuarioId: string,
  grados: readonly GradoLiceo[],
): Promise<{ id: string; promedios: PromediosRecord }> {
  const promedios = promediosDelRecord(grados);
  const r = await c.query<{ id: string }>(
    `INSERT INTO record_liceo (estudiante_id, creado_por, confirmado_por, confirmado_at, borrador)
     VALUES ($1, $2, $2, now(), NULL)
     ON CONFLICT (estudiante_id) DO UPDATE SET confirmado_por = $2, confirmado_at = now(), borrador = NULL, updated_at = now()
     RETURNING id`,
    [estudianteId, usuarioId],
  );
  const id = r.rows[0].id;

  // Se reemplaza lo confirmado por lo revisado: agregar el 6.º más adelante es
  // editar el récord y volver a confirmar, y los dos promedios se recalculan.
  await c.query(`DELETE FROM record_liceo_grado WHERE record_id = $1`, [id]);

  for (const g of grados) {
    const rg = await c.query<{ id: string }>(
      `INSERT INTO record_liceo_grado (record_id, grado, anio_inicio, anio_fin, centro) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [id, g.grado, g.anioInicio, g.anioInicio + 1, g.centro],
    );

    for (const [i, n] of g.notas.entries()) {
      await c.query(`INSERT INTO record_liceo_nota (grado_id, orden, materia, es_modulo, nota) VALUES ($1, $2, $3, $4, $5)`, [rg.rows[0].id, i + 1, n.materia, n.esModulo, n.nota]);
    }
  }

  await c.query(`UPDATE archivo_academico SET pendiente = false WHERE record_liceo_id = $1`, [id]);
  await c.query(`UPDATE estudiante SET promedio_secundaria = $2, promedio_secundaria_anual = $3 WHERE id = $1`, [estudianteId, promedios.global, promedios.anual]);

  return { id, promedios };
}
