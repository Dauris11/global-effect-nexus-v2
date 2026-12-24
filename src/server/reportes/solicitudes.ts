import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import type { Periodo } from "@/lib/periodo-reporte";
import { ESTADOS_ABIERTOS, type EstadoSolicitud, type TipoSolicitud } from "@/lib/solicitudes";

/**
 * Reporte de solicitudes: cuántas llegan, de qué, y cuánto tardan en resolverse. Cuenta las RECIBIDAS en el período, con
 * el estado que tienen hoy. Sin montos: el dinero de gastos y compras es del módulo de Contabilidad.
 */
type Rango = Pick<Periodo, "desde" | "hasta">;

const DIA = "(s.created_at AT TIME ZONE 'America/Santo_Domingo')::date";
const EN_PERIODO = `${DIA} >= $1::date AND ${DIA} < $2::date`;
/** Días hasta cerrarla. Una abierta no tiene: contarla con lo que lleva esperando mezclaría dos cosas; un cierre anterior a la creación (datos de ejemplo) es un error de fecha y no resta. */
const DIAS_CIERRE = `round((avg(extract(epoch FROM s.resuelta_en - s.created_at) / 86400) FILTER (WHERE s.resuelta_en >= s.created_at AND s.estado <> ALL($3::text[]) AND s.estado <> 'cancelada'))::numeric, 1)::float`;
const CUENTAS = `count(*)::int AS recibidas,
            count(*) FILTER (WHERE s.estado = ANY($3::text[]))::int AS abiertas,
            count(*) FILTER (WHERE s.estado = 'rechazada')::int AS rechazadas,
            count(*) FILTER (WHERE s.estado = 'cancelada')::int AS canceladas,
            ${DIAS_CIERRE} AS dias`;

export type CuentaSolicitudes = { recibidas: number; abiertas: number; rechazadas: number; canceladas: number; dias: number | null };

const valores = (p: Rango) => [p.desde, p.hasta, ESTADOS_ABIERTOS];

export async function resumenSolicitudes(p: Rango): Promise<CuentaSolicitudes> {
  // Un agregado sin GROUP BY siempre devuelve su fila.
  return (await consultarUna<CuentaSolicitudes>(`SELECT ${CUENTAS} FROM solicitud s WHERE ${EN_PERIODO}`, valores(p)))!;
}

export async function solicitudesPorTipo(p: Rango): Promise<(CuentaSolicitudes & { tipo: TipoSolicitud })[]> {
  return consultar(`SELECT s.tipo, ${CUENTAS} FROM solicitud s WHERE ${EN_PERIODO} GROUP BY s.tipo ORDER BY recibidas DESC, s.tipo`, valores(p));
}

export async function solicitudesPorEstado(p: Rango): Promise<{ estado: EstadoSolicitud; total: number }[]> {
  return consultar(`SELECT s.estado, count(*)::int AS total FROM solicitud s WHERE ${EN_PERIODO} GROUP BY s.estado ORDER BY total DESC, s.estado`, [p.desde, p.hasta]);
}

/** `rol` es NULL si la cuenta de quien pidió ya no existe. */
export async function solicitudesPorRol(p: Rango): Promise<{ rol: string | null; total: number }[]> {
  return consultar(
    `SELECT r.nombre AS rol, count(*)::int AS total
       FROM solicitud s LEFT JOIN usuario u ON u.id = s.solicitante_id LEFT JOIN rol r ON r.id = u.rol_id
      WHERE ${EN_PERIODO} GROUP BY r.nombre ORDER BY total DESC, r.nombre`,
    [p.desde, p.hasta],
  );
}

export type SolicitudEnEspera = { id: string; folio: number; titulo: string; tipo: TipoSolicitud; estado: EstadoSolicitud; pide: string | null; responsable: string | null; dias: number };

/** Lo que sigue abierto HOY, de cualquier fecha y de lo más viejo a lo más nuevo: un período escondería justo lo olvidado. */
export async function solicitudesEnEspera(): Promise<SolicitudEnEspera[]> {
  return consultar<SolicitudEnEspera>(
    `SELECT s.id, s.folio::int AS folio, s.titulo, s.tipo, s.estado, coalesce(so.nombre, e.nombre) AS pide, re.nombre AS responsable,
            (${SQL_HOY_RD} - ${DIA})::int AS dias
       FROM solicitud s
       LEFT JOIN usuario so ON so.id = s.solicitante_id
       LEFT JOIN usuario re ON re.id = s.responsable_id
       LEFT JOIN estudiante e ON e.id = s.estudiante_id
      WHERE s.estado = ANY($1::text[])
      ORDER BY s.created_at`,
    [ESTADOS_ABIERTOS],
  );
}
