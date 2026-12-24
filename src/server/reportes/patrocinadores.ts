import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { DIAS_PARA_RENOVAR, type TipoPatrocinador } from "@/lib/patrocinadores";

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

export type PatrocinioPorTipo = { tipo: TipoPatrocinador; patrocinadores: number; conBecados: number; becados: number };

/** Patrocinadores activos por tipo, también los que hoy no acompañan a nadie. */
export function patrocinioPorTipo(): Promise<PatrocinioPorTipo[]> {
  return consultar<PatrocinioPorTipo>(
    `SELECT p.tipo::text AS tipo, count(DISTINCT p.id)::int AS patrocinadores,
            count(DISTINCT p.id) FILTER (WHERE e.id IS NOT NULL)::int AS "conBecados", count(DISTINCT e.id)::int AS becados
       FROM patrocinador p
       LEFT JOIN asignacion_beca a ON a.patrocinador_id = p.id AND a.estado = 'activo'
       LEFT JOIN estudiante e ON e.id = a.estudiante_id AND e.tipo = 'becado' AND e.estado = 'activo'
      WHERE p.estado = 'activo'
      GROUP BY p.tipo ORDER BY patrocinadores DESC, p.tipo::text`,
  );
}

export function patrocinadoresPorEstado(): Promise<{ estado: string; total: number }[]> {
  return consultar(`SELECT estado, count(*)::int AS total FROM patrocinador GROUP BY estado ORDER BY total DESC, estado`);
}

export type CoberturaUniversidad = { nombre: string; becados: number; conPatrocinador: number };

/** Becados activos de cada universidad y cuántos llevan patrocinador. `''` = sin universidad, como en `becadosPorUniversidad`. */
export function coberturaPorUniversidad(): Promise<CoberturaUniversidad[]> {
  return consultar<CoberturaUniversidad>(
    `SELECT coalesce(u.siglas, nullif(e.universidad, ''), '') AS nombre, count(*)::int AS becados,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM asignacion_beca a WHERE a.estudiante_id = e.id AND a.estado = 'activo'))::int AS "conPatrocinador"
       FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id
      WHERE e.tipo = 'becado' AND e.estado = 'activo'
      GROUP BY 1 ORDER BY becados DESC, nombre`,
  );
}

export type PatrocinioConFin = { id: string; estudiante_id: string; estudiante: string; patrocinador: string; termina: string; situacion: "vencido" | "pronto" | "vigente" };

/** Patrocinios activos con fecha de término, del más próximo al más lejano. El plazo de «pronto» es el del aviso de Inicio. */
export function patrociniosConFin(): Promise<PatrocinioConFin[]> {
  return consultar<PatrocinioConFin>(
    `SELECT a.id, e.id AS estudiante_id, e.nombre AS estudiante, p.nombre AS patrocinador, a.fecha_fin::text AS termina,
            CASE WHEN a.fecha_fin < ${SQL_HOY_RD} THEN 'vencido' WHEN a.fecha_fin <= ${SQL_HOY_RD} + $1::int THEN 'pronto' ELSE 'vigente' END AS situacion
       FROM asignacion_beca a
       JOIN estudiante e ON e.id = a.estudiante_id AND e.tipo = 'becado' AND e.estado = 'activo'
       JOIN patrocinador p ON p.id = a.patrocinador_id
      WHERE a.estado = 'activo' AND a.fecha_fin IS NOT NULL
      ORDER BY a.fecha_fin, e.nombre`,
    [DIAS_PARA_RENOVAR],
  );
}

export type PatrocinioFueraDeCuenta = { id: string; estudiante_id: string; estudiante: string; estado: string; patrocinador: string };

/** Patrocinios abiertos de quien no es becado activo (un graduado, un postulado): no entran en las cifras, y conviene revisarlos. */
export function patrociniosDeNoActivos(): Promise<PatrocinioFueraDeCuenta[]> {
  return consultar<PatrocinioFueraDeCuenta>(
    `SELECT a.id, e.id AS estudiante_id, e.nombre AS estudiante, e.estado::text AS estado, p.nombre AS patrocinador
       FROM asignacion_beca a JOIN estudiante e ON e.id = a.estudiante_id JOIN patrocinador p ON p.id = a.patrocinador_id
      WHERE a.estado = 'activo' AND NOT (e.tipo = 'becado' AND e.estado = 'activo')
      ORDER BY e.nombre`,
  );
}
