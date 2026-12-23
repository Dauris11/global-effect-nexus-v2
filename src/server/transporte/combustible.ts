import { consultar } from "@/lib/db";
import type { CargaCombustible, OrigenCombustible, RendimientoMes } from "@/lib/combustible";
import { enlaceDeDocumento } from "@/lib/supabase/almacen";

/**
 * Lecturas del combustible de la guagua (migraciones 0211, 0227 y 0228). Lo lleva contabilidad; el pago de cada
 * carga vive en `combustible-dinero.ts`. El rendimiento solo sale si TODAS las cargas del mes traen odómetro; y se calcula con el odómetro de
 * las cargas (de la primera a la última del mes) entre los galones cargados DESPUÉS de la primera: el tanque
 * de la primera carga se gastó antes, en kilómetros que no caen en el mes.
 */

export async function cargasRecientes(limite = 60): Promise<CargaCombustible[]> {
  const filas = await consultar<Omit<CargaCombustible, "reciboUrl"> & { recibo_ruta: string | null }>(
    `SELECT c.id, to_char(c.fecha, 'YYYY-MM-DD') AS fecha, c.galones::float AS galones, c.monto::float AS monto,
            c.odometro, c.estacion, c.nota, c.recibo_ruta, u.nombre AS chofer, r.nombre AS "registradaPor",
            c.anulada_en IS NOT NULL AS anulada, c.motivo_anulacion AS "motivoAnulacion",
            COALESCE(cj.nombre, cb.nombre) AS "pagadoCon"
       FROM transporte_carga_combustible c
       JOIN usuario u ON u.id = c.chofer_id
       LEFT JOIN usuario r ON r.id = c.registrado_por
       LEFT JOIN contabilidad.caja cj ON cj.id = c.caja_id
       LEFT JOIN contabilidad.cuenta_bancaria cb ON cb.id = c.cuenta_bancaria_id
      ORDER BY c.fecha DESC, c.creado_en DESC
      LIMIT $1`,
    [limite],
  );

  return Promise.all(
    filas.map(async ({ recibo_ruta, ...f }) => ({ ...f, reciboUrl: recibo_ruta ? await enlaceDeDocumento(recibo_ruta) : null })),
  );
}

export async function rendimientoPorMes(meses = 6): Promise<RendimientoMes[]> {
  return consultar<RendimientoMes>(
    `WITH c AS (
       SELECT to_char(fecha, 'YYYY-MM') AS mes, fecha, creado_en, galones, monto, odometro,
              row_number() OVER (PARTITION BY to_char(fecha, 'YYYY-MM') ORDER BY odometro, creado_en) AS n
         FROM transporte_carga_combustible
        WHERE anulada_en IS NULL
          AND fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date) - ($1::int - 1) * interval '1 month'
     )
     SELECT mes,
            count(*)::int AS cargas,
            sum(galones)::float AS galones,
            sum(monto)::float AS monto,
            CASE WHEN count(odometro) > 1 THEN (max(odometro) - min(odometro))::int END AS km,
            CASE WHEN count(*) > 1 AND count(odometro) = count(*) AND sum(galones) FILTER (WHERE n > 1) > 0
                 THEN round(((max(odometro) - min(odometro)) / sum(galones) FILTER (WHERE n > 1))::numeric, 1)::float
            END AS "kmPorGalon"
       FROM c
      GROUP BY mes
      ORDER BY mes DESC`,
    [meses],
  );
}

/** Quién manejaba: las cuentas con rol chofer activas. */
export async function choferesActivos(): Promise<{ id: string; nombre: string }[]> {
  return consultar(
    `SELECT u.id, u.nombre FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE r.nombre = 'chofer' AND u.activo ORDER BY u.nombre`,
  );
}

/** El último odómetro conocido (carga o viaje), para proponerlo y para frenar un número que retrocede. */
export async function ultimoOdometro(): Promise<number | null> {
  const fila = await consultar<{ km: number | null }>(
    `SELECT GREATEST(
              (SELECT max(odometro) FROM transporte_carga_combustible WHERE anulada_en IS NULL),
              (SELECT max(GREATEST(coalesce(odometro_inicio, 0), coalesce(odometro_fin, 0))) FROM transporte_viaje)
            ) AS km`,
  );

  return fila[0]?.km && fila[0].km > 0 ? fila[0].km : null;
}

/**
 * De dónde puede salir el dinero, en pesos. Una caja chica sin desglose de billetes o una caja general cerrada no
 * pueden pagar, así que no se ofrecen; la acción lo vuelve a comprobar con la fila bloqueada.
 */
export async function origenesCombustible(): Promise<OrigenCombustible[]> {
  return consultar<OrigenCombustible>(
    `SELECT c.tipo, c.id, c.nombre, c.saldo_actual::float AS saldo,
            COALESCE((SELECT json_agg(json_build_object('denominacion', d.denominacion::float, 'tipo', d.tipo, 'cantidad', d.cantidad) ORDER BY d.denominacion DESC)
                        FROM contabilidad.caja_desglose d WHERE d.caja_id = c.id), '[]'::json) AS desglose
       FROM contabilidad.caja c
      WHERE c.eliminada_en IS NULL AND c.estado = 'activa' AND c.moneda = 'DOP' AND c.desglose_configurado
        AND (c.tipo = 'caja_chica' OR COALESCE(c.abierta, true))
     UNION ALL
     SELECT 'banco', cb.id, cb.nombre,
            (cb.saldo_inicial + COALESCE((SELECT sum(m.importe) FROM contabilidad.movimiento_bancario m
                                           WHERE m.cuenta_id = cb.id AND m.estado = 'vigente'), 0))::float,
            '[]'::json
       FROM contabilidad.cuenta_bancaria cb
      WHERE cb.estado = 'activa' AND cb.moneda = 'DOP'
      ORDER BY 1 DESC, 3`,
  );
}
