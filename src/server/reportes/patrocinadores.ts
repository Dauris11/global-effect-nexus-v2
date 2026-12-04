import { consultar, consultarUna } from "@/lib/db";

export type CifrasPatrocinio = { activos: number; conBecados: number; becadosPatrocinados: number; soloFundacion: number };
export type BecadosDePatrocinador = { id: string; nombre: string; valor: number };

/**
 * Patrocinio (ronda 4). Quien beca es la Fundación: el patrocinador es opcional, puede patrocinar a varios y su
 * dinero entra a la Fundación. Por eso «solo la Fundación» no es una alerta, es la otra mitad del reparto.
 * Sin montos: el dinero de los patrocinadores sigue siendo del resumen (owner) y de Contabilidad.
 */
export async function cifrasDePatrocinio(): Promise<CifrasPatrocinio> {
  const f = await consultarUna<CifrasPatrocinio>(
    `WITH activas AS (
       SELECT DISTINCT a.estudiante_id, a.patrocinador_id
         FROM asignacion_beca a JOIN estudiante e ON e.id = a.estudiante_id
        WHERE a.estado = 'activo' AND e.tipo = 'becado' AND e.estado = 'activo')
     SELECT (SELECT count(*)::int FROM patrocinador WHERE estado = 'activo') AS activos,
            (SELECT count(DISTINCT patrocinador_id)::int FROM activas) AS "conBecados",
            (SELECT count(DISTINCT estudiante_id)::int FROM activas) AS "becadosPatrocinados",
            (SELECT count(*)::int FROM estudiante e
              WHERE e.tipo = 'becado' AND e.estado = 'activo'
                AND NOT EXISTS (SELECT 1 FROM activas x WHERE x.estudiante_id = e.id)) AS "soloFundacion"`,
  );

  return f ?? { activos: 0, conBecados: 0, becadosPatrocinados: 0, soloFundacion: 0 };
}

/** Becados activos por patrocinador, de más a menos. */
export function becadosPorPatrocinador(): Promise<BecadosDePatrocinador[]> {
  return consultar<BecadosDePatrocinador>(
    `SELECT p.id, p.nombre, count(DISTINCT a.estudiante_id)::int AS valor
       FROM asignacion_beca a
       JOIN patrocinador p ON p.id = a.patrocinador_id
       JOIN estudiante e ON e.id = a.estudiante_id AND e.tipo = 'becado' AND e.estado = 'activo'
      WHERE a.estado = 'activo'
      GROUP BY p.id, p.nombre
      ORDER BY valor DESC, p.nombre`,
  );
}
