import { consultar, consultarUna } from "@/lib/db";
import type { Periodo } from "@/lib/periodo-reporte";
import { sqlSeguiaViajando } from "@/server/transporte/reglas";

/**
 * Reporte de transporte: guagua y pasaje, en un período (`desde` incluido, `hasta` excluido).
 *
 * **Guagua.** Un viaje es un `transporte_viaje` no cancelado. Sus pasajeros son los mismos que
 * ve el chofer (`obtenerPasajerosHorario`): los recurrentes de ese día de la semana más los
 * puntuales de esa fecha, sin repetir. `pasajeros` son los **inscritos**; `subieron`, los que el
 * chofer marcó al abordar (`transporte_pasajero_dia.abordo_en` o `presente`), y es NULL en un viaje
 * sin ninguna marca: no se sabe cuántos subieron, que no es lo mismo que cero. Un recurrente cuenta desde el día en que se inscribió
 * y mientras seguía en la Fundación ese día (`sqlSeguiaViajando`).
 *
 * **Pasaje.** Solicitudes `PASAJE` entregadas, por la fecha de entrega en La Vega. El
 * estudiante sale de la solicitud o, si la pidió él mismo, de su cuenta.
 *
 * Lo que se pagó es dato contable: solo se consulta con `conDinero`, que la pantalla saca del permiso de contabilidad.
 * Sin él los montos salen en NULL de la base.
 */

const PASAJEROS = `
  WITH viajes AS (
    SELECT v.id, v.fecha, v.horario_id, v.estado
      FROM transporte_viaje v
     WHERE v.fecha >= $1::date AND v.fecha < $2::date AND v.estado <> 'cancelado'
  ),
  pasajeros AS (
    SELECT DISTINCT ON (viaje_id, clave) *
      FROM (
        SELECT vj.id AS viaje_id, vj.fecha, vj.horario_id, r.estudiante_id::text AS clave, r.parada_abordaje_id AS parada, false AS presente
          FROM viajes vj
          JOIN transporte_inscripcion_recurrente r
            ON r.horario_id = vj.horario_id AND r.activo
           AND r.dia_semana = EXTRACT(ISODOW FROM vj.fecha)::smallint
           AND (r.creado_en AT TIME ZONE 'America/Santo_Domingo')::date <= vj.fecha
           AND ${sqlSeguiaViajando("r.estudiante_id", "vj.fecha")}
        UNION ALL
        SELECT vj.id, vj.fecha, vj.horario_id, COALESCE(d.estudiante_id::text, d.id::text), d.parada_abordaje_id, d.presente
          FROM viajes vj
          JOIN transporte_inscripcion_diaria d ON d.horario_id = vj.horario_id AND d.fecha = vj.fecha
      ) todos
     ORDER BY viaje_id, clave, presente DESC
  ),
  por_viaje AS (
    SELECT vj.id, vj.fecha, vj.horario_id, vj.estado, count(p.clave)::int AS pasajeros,
           nullif(count(p.clave) FILTER (WHERE p.presente OR s.abordo_en IS NOT NULL), 0)::int AS subieron
      FROM viajes vj LEFT JOIN pasajeros p ON p.viaje_id = vj.id
      LEFT JOIN transporte_pasajero_dia s ON s.fecha = p.fecha AND s.horario_id = p.horario_id AND s.clave::text = p.clave
     GROUP BY vj.id, vj.fecha, vj.horario_id, vj.estado
  )`;

export type ResumenGuagua = { viajes: number; pasajeros: number; subieron: number | null; estudiantes: number; promedio: number; maximo: number };

export async function resumenGuagua(p: Periodo): Promise<ResumenGuagua> {
  const fila = await consultarUna<ResumenGuagua>(
    `${PASAJEROS}
     SELECT (SELECT count(*) FROM por_viaje)::int AS viajes,
            (SELECT coalesce(sum(pasajeros), 0) FROM por_viaje)::int AS pasajeros,
            (SELECT sum(subieron) FROM por_viaje)::int AS subieron,
            (SELECT count(DISTINCT clave) FROM pasajeros)::int AS estudiantes,
            (SELECT coalesce(round(avg(pasajeros), 1), 0) FROM por_viaje)::float AS promedio,
            (SELECT coalesce(max(pasajeros), 0) FROM por_viaje)::int AS maximo`,
    [p.desde, p.hasta],
  );

  return fila ?? { viajes: 0, pasajeros: 0, subieron: null, estudiantes: 0, promedio: 0, maximo: 0 };
}

export type ViajeLleno = { fecha: string; horario: string; hora: string; ruta: string; estado: string; pasajeros: number; subieron: number | null };

/** Los viajes con más gente del período, para ver dónde hace falta otra guagua u otro horario. */
export async function viajesMasLlenos(p: Periodo, limite = 10): Promise<ViajeLleno[]> {
  return consultar<ViajeLleno>(
    `${PASAJEROS}
     SELECT to_char(v.fecha, 'YYYY-MM-DD') AS fecha, h.nombre AS horario, to_char(h.hora_salida, 'HH24:MI') AS hora,
            r.nombre AS ruta, v.estado, v.pasajeros, v.subieron
       FROM por_viaje v
       JOIN transporte_horario h ON h.id = v.horario_id
       JOIN transporte_ruta r ON r.id = h.ruta_id
      ORDER BY v.pasajeros DESC, v.fecha DESC
      LIMIT $3`,
    [p.desde, p.hasta, limite],
  );
}

export type FilaConteo = { nombre: string; viajes: number; pasajeros: number; subieron: number | null };

/** Uso por horario (con su ruta): qué salidas se llenan y cuáles van vacías. */
export async function usoPorHorario(p: Periodo): Promise<FilaConteo[]> {
  return consultar<FilaConteo>(
    `${PASAJEROS}
     SELECT to_char(h.hora_salida, 'HH24:MI') || ' · ' || h.nombre AS nombre,
            count(*)::int AS viajes, sum(v.pasajeros)::int AS pasajeros, sum(v.subieron)::int AS subieron
       FROM por_viaje v JOIN transporte_horario h ON h.id = v.horario_id
      GROUP BY h.id, h.nombre, h.hora_salida
      ORDER BY pasajeros DESC`,
    [p.desde, p.hasta],
  );
}

/** Uso por día de la semana (1 = lunes): qué días piden más guagua. */
export async function usoPorDiaSemana(p: Periodo): Promise<{ dia: number; viajes: number; pasajeros: number }[]> {
  return consultar(
    `${PASAJEROS}
     SELECT EXTRACT(ISODOW FROM fecha)::int AS dia, count(*)::int AS viajes, sum(pasajeros)::int AS pasajeros
       FROM por_viaje GROUP BY 1 ORDER BY 1`,
    [p.desde, p.hasta],
  );
}

/** Paradas donde más gente sube. */
export async function usoPorParada(p: Periodo): Promise<{ nombre: string; pasajeros: number }[]> {
  return consultar(
    `${PASAJEROS}
     SELECT pa.nombre, count(*)::int AS pasajeros
       FROM pasajeros x JOIN transporte_parada pa ON pa.id = x.parada
      GROUP BY pa.id, pa.nombre ORDER BY pasajeros DESC LIMIT 12`,
    [p.desde, p.hasta],
  );
}

const CTE_ENTREGAS = `
  entregas AS (
    SELECT s.id, coalesce(s.monto_entregado, s.monto, 0)::numeric AS monto, s.lugar_pasaje_id,
           coalesce(s.estudiante_id, e.id) AS estudiante_id,
           (s.entregado_en AT TIME ZONE 'America/Santo_Domingo')::date AS dia
      FROM solicitud s
      LEFT JOIN estudiante e ON e.usuario_id = s.solicitante_id
     WHERE s.tipo = 'PASAJE' AND s.estado = 'entregado' AND s.entregado_en IS NOT NULL
       AND (s.entregado_en AT TIME ZONE 'America/Santo_Domingo')::date >= $1::date
       AND (s.entregado_en AT TIME ZONE 'America/Santo_Domingo')::date < $2::date
  )`;

const ENTREGAS = `WITH ${CTE_ENTREGAS}`;

export type ResumenPasaje = { entregas: number; estudiantes: number; monto: number | null };

export async function resumenPasaje(p: Periodo, conDinero: boolean): Promise<ResumenPasaje> {
  const fila = await consultarUna<ResumenPasaje>(
    `${ENTREGAS}
     SELECT count(*)::int AS entregas, count(DISTINCT estudiante_id)::int AS estudiantes, CASE WHEN $3::boolean THEN coalesce(sum(monto), 0)::float END AS monto
       FROM entregas`,
    [p.desde, p.hasta, conDinero],
  );

  return fila ?? { entregas: 0, estudiantes: 0, monto: conDinero ? 0 : null };
}

/** Pasaje por lugar de destino: a dónde se va. */
export async function pasajePorLugar(p: Periodo): Promise<{ nombre: string; entregas: number }[]> {
  return consultar(
    `${ENTREGAS}
     SELECT coalesce(l.nombre, '') AS nombre, count(*)::int AS entregas
       FROM entregas x LEFT JOIN lugar_pasaje l ON l.id = x.lugar_pasaje_id
      GROUP BY 1 ORDER BY entregas DESC, nombre`,
    [p.desde, p.hasta],
  );
}

export type UsuarioTransporte = { id: string; nombre: string; viajes: number; pasajes: number; monto: number | null };

/** Quiénes más usan el transporte (guagua y pasaje juntos). */
export async function quienesMasUsan(p: Periodo, conDinero: boolean, limite = 15): Promise<UsuarioTransporte[]> {
  return consultar<UsuarioTransporte>(
    `${PASAJEROS},
     ${CTE_ENTREGAS}
     SELECT e.id, e.nombre,
            coalesce(g.viajes, 0)::int AS viajes, coalesce(x.pasajes, 0)::int AS pasajes, CASE WHEN $4::boolean THEN coalesce(x.monto, 0)::float END AS monto
       FROM estudiante e
       LEFT JOIN (SELECT clave, count(*) AS viajes FROM pasajeros GROUP BY clave) g ON g.clave = e.id::text
       LEFT JOIN (SELECT estudiante_id, count(*) AS pasajes, sum(monto) AS monto FROM entregas GROUP BY 1) x ON x.estudiante_id = e.id
      WHERE g.viajes IS NOT NULL OR x.pasajes IS NOT NULL
      ORDER BY coalesce(g.viajes, 0) + coalesce(x.pasajes, 0) DESC, e.nombre
      LIMIT $3`,
    [p.desde, p.hasta, limite, conDinero],
  );
}

export type PuntoTendencia = { clave: string; pasajeros: number; pasajes: number };

/** Tendencia: por día (semana, mes) o por mes (año). Las claves sin uso las rellena la página. */
export async function tendenciaTransporte(p: Periodo): Promise<PuntoTendencia[]> {
  const formato = p.agrupar === "mes" ? "YYYY-MM" : "YYYY-MM-DD";

  return consultar<PuntoTendencia>(
    `${PASAJEROS},
     ${CTE_ENTREGAS},
     g AS (SELECT to_char(fecha, $3) AS clave, sum(pasajeros)::int AS pasajeros FROM por_viaje GROUP BY 1),
     s AS (SELECT to_char(dia, $3) AS clave, count(*)::int AS pasajes FROM entregas GROUP BY 1)
     SELECT coalesce(g.clave, s.clave) AS clave, coalesce(g.pasajeros, 0) AS pasajeros, coalesce(s.pasajes, 0) AS pasajes
       FROM g FULL JOIN s ON s.clave = g.clave
      ORDER BY 1`,
    [p.desde, p.hasta, formato],
  );
}
