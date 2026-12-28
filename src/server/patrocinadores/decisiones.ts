import type { PoolClient } from "pg";

import { consultar } from "@/lib/db";
import { ESTADOS_DE_SALIDA } from "@/lib/expedientes";
import { claveDia } from "@/lib/fechas";
import { cerrarPatrocinio } from "@/server/expedientes/salida";

export type PatrocinioPorDecidir = {
  beca: string;
  estudiante_id: string;
  estudiante: string;
  situacion: string;
  patrocinador: string;
  /** Desde cuándo está en esa situación (AAAA-MM-DD). */
  desde: string;
  motivo: string | null;
};

/**
 * Patrocinios abiertos de gente que ya salió y sobre los que nadie decidió. Se deduce, no se guarda: así entran también los que
 * quedaron abiertos antes de la regla. Una decisión de mantener vale para ESA salida: si vuelve y sale otra vez, se pregunta de nuevo.
 */
const SQL_POR_DECIDIR = `
  FROM asignacion_beca a
  JOIN estudiante e ON e.id = a.estudiante_id
  JOIN patrocinador p ON p.id = a.patrocinador_id
  LEFT JOIN LATERAL (SELECT t.motivo, t.creado_en, t.fecha_efectiva FROM estudiante_etapa t
                      WHERE t.estudiante_id = e.id AND t.estado_nuevo = e.estado ORDER BY t.creado_en DESC, t.id DESC LIMIT 1) s ON TRUE
 WHERE a.estado = 'activo' AND e.estado::text = ANY($1)
   AND NOT EXISTS (SELECT 1 FROM patrocinio_decision d
                    WHERE d.asignacion_beca_id = a.id AND d.decision = 'mantener' AND d.situacion = e.estado::text
                      AND d.decidida_en >= coalesce(s.creado_en, '-infinity'))`;

export async function patrociniosPorDecidir(): Promise<PatrocinioPorDecidir[]> {
  return consultar<PatrocinioPorDecidir>(
    `SELECT a.id AS beca, e.id AS estudiante_id, e.nombre AS estudiante, e.estado::text AS situacion, p.nombre AS patrocinador,
            coalesce(s.fecha_efectiva, (s.creado_en AT TIME ZONE 'America/Santo_Domingo')::date, a.fecha_inicio)::text AS desde, s.motivo
       ${SQL_POR_DECIDIR}
      ORDER BY desde, e.nombre LIMIT 200`,
    [ESTADOS_DE_SALIDA],
  );
}

export const DECISIONES_PATROCINIO = ["mantener", "cerrar"] as const;
export type DecisionPatrocinio = (typeof DECISIONES_PATROCINIO)[number];

/** Dentro de una transacción. `null` si ya no estaba pendiente (alguien decidió antes o el estudiante volvió). */
export async function aplicarDecision(
  cliente: PoolClient,
  d: { beca: string; decision: DecisionPatrocinio; nota: string | null; porId: string },
): Promise<{ estudianteId: string; situacion: string } | null> {
  // El estudiante primero, como hace `cambiarSituacion`: las dos cosas a la vez esperan turno en vez de cruzarse.
  const ficha = await cliente.query<{ id: string }>(
    `SELECT e.id FROM estudiante e WHERE e.id = (SELECT estudiante_id FROM asignacion_beca WHERE id = $1) FOR UPDATE`,
    [d.beca],
  );

  if (!ficha.rows[0]) return null;
  const { rows } = await cliente.query<{ situacion: string }>(`SELECT e.estado::text AS situacion ${SQL_POR_DECIDIR} AND a.id = $2`, [ESTADOS_DE_SALIDA, d.beca]);

  if (!rows[0]) return null;

  await cliente.query(`INSERT INTO patrocinio_decision (asignacion_beca_id, situacion, decision, nota, decidida_por) VALUES ($1, $2, $3, $4, $5)`, [
    d.beca,
    rows[0].situacion,
    d.decision,
    d.nota,
    d.porId,
  ]);
  if (d.decision === "cerrar") await cerrarPatrocinio(cliente, ficha.rows[0].id, claveDia());

  return { estudianteId: ficha.rows[0].id, situacion: rows[0].situacion };
}
