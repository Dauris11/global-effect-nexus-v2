import { consultar, consultarUna } from "@/lib/db";
import type { EstadoCarta } from "@/lib/correos-patrocinador";
import type { SituacionReunion } from "@/lib/servicio-mensual";
import { sqlEntradaAcademia } from "@/server/expedientes/entrada-academia";
import { sqlEstadoEnFecha } from "@/server/expedientes/estado-en-fecha";
import { CASOS_CARTA, unirCartaDelMes } from "@/server/correos/carta-del-mes";

/**
 * Lo que se sigue del estudiante mes a mes y lo que lo ata a su patrocinador.
 * Se pide una sola vez al abrir la ficha (las pestañas del detalle son del
 * cliente y no recargan): son unas decenas de filas de UNA persona.
 */

export type MesSeguimiento = {
  mes: string;
  servicio: boolean;
  /** En la Academia de Liderazgo no se pide servicio: ese mes no es una falta. */
  servicioAplica: boolean;
  reunion: boolean;
  servicioExcusado: boolean;
  reunionExcusada: boolean;
  reunionSituacion: SituacionReunion;
  /** Cuándo fue la reunión de ese mes y, si asistió, a qué hora llegó y quién lo registró. */
  reunionFecha: string | null;
  reunionHora: string | null;
  reunionPor: string | null;
  /** Derivado de `correo_patrocinador`: nadie lo marca a mano. */
  carta: EstadoCarta;
};

export type EtapaExpediente = {
  estado_anterior: string | null;
  estado_nuevo: string;
  motivo: string | null;
  por: string | null;
  cuando: string;
};

export type AsignacionPatrocinio = {
  id: string;
  patrocinador_id: string;
  patrocinador: string;
  pais: string | null;
  idioma: "es" | "en";
  monto: number;
  desde: string;
  hasta: string | null;
  activa: boolean;
};

export type SeguimientoExpediente = {
  meses: MesSeguimiento[];
  etapas: EtapaExpediente[];
  /** Fecha en que pasó a «graduado» según el historial de etapas, si consta. */
  graduadoEl: string | null;
  asignaciones: AsignacionPatrocinio[];
};

export type CambioDePlan = {
  de: string;
  a: string;
  por: string | null;
  cuando: string;
};

const ETIQUETA_PLAN = (u: string | null, c: string | null, p: string | null) => [u, c, p ? `v. ${p}` : null].filter(Boolean).join(" · ") || "—";

/** Cambios de universidad, carrera o plan de estudios del estudiante, del más reciente al más antiguo. */
export async function cambiosDePlanDelEstudiante(estudianteId: string): Promise<CambioDePlan[]> {
  const filas = await consultar<{ de_universidad: string | null; de_carrera: string | null; de_plan: string | null; a_universidad: string | null; a_carrera: string | null; a_plan: string | null; por: string | null; cuando: string }>(
    `SELECT c.de_universidad, c.de_carrera, c.de_plan, c.a_universidad, c.a_carrera, c.a_plan, u.nombre AS por, c.creado_en::text AS cuando
       FROM estudiante_cambio_plan c LEFT JOIN usuario u ON u.id = c.usuario_id
      WHERE c.estudiante_id = $1 ORDER BY c.creado_en DESC`,
    [estudianteId],
  );

  return filas.map((f) => ({ de: ETIQUETA_PLAN(f.de_universidad, f.de_carrera, f.de_plan), a: ETIQUETA_PLAN(f.a_universidad, f.a_carrera, f.a_plan), por: f.por, cuando: f.cuando }));
}

export async function seguimientoDelEstudiante(estudianteId: string): Promise<SeguimientoExpediente> {
  const [meses, etapas, graduado, asignaciones] = await Promise.all([
    consultar<MesSeguimiento>(
      `WITH rd AS (SELECT date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo')::date AS mes0),
            meses AS (SELECT to_char(d, 'YYYY-MM') AS mes
                        FROM rd, generate_series(
                               -- Un año, o desde su primera marca: la asistencia de antes también es suya.
                               least(rd.mes0 - interval '11 months', (SELECT to_date(min(r0.mes), 'YYYY-MM') FROM registro_servicio r0 WHERE r0.estudiante_id = $1)),
                               rd.mes0, interval '1 month') d),
            alta AS (SELECT to_char(least(e.fecha_ingreso, ${sqlEntradaAcademia("e.id")}), 'YYYY-MM') AS desde FROM estudiante e WHERE e.id = $1)
       SELECT m.mes,
              coalesce(r.hizo_servicio, false)   AS servicio,
              ${sqlEstadoEnFecha("$1::uuid", "(to_date(m.mes, 'YYYY-MM') + interval '1 month - 1 day')::date")} <> 'academia_liderazgo' AS "servicioAplica",
              coalesce(r.asistio_reunion, false) AS reunion,
              coalesce(r.servicio_excusado, false) AS "servicioExcusado",
              coalesce(r.reunion_excusada, false)  AS "reunionExcusada",
              public.situacion_reunion_mensual(m.mes) AS "reunionSituacion",
              public.fecha_reunion_mensual(m.mes)::text AS "reunionFecha",
              to_char(rs.reunion_marcada_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS "reunionHora",
              ru.nombre AS "reunionPor",
              -- Solo escribe carta quien tenía patrocinador ESE mes: una asignación que ya terminó,
                   -- o que empezó después, no obliga a nada.
              CASE WHEN NOT EXISTS (
                          SELECT 1 FROM asignacion_beca a
                           WHERE a.estudiante_id = $1
                             AND a.fecha_inicio < (to_date(m.mes, 'YYYY-MM') + interval '1 month')
                             AND (a.fecha_fin IS NULL OR a.fecha_fin >= to_date(m.mes, 'YYYY-MM'))) THEN 'no_aplica'
                   ${CASOS_CARTA} END AS carta
         FROM meses m
         CROSS JOIN alta
         LEFT JOIN cumplimiento_mensual r ON r.estudiante_id = $1 AND r.mes = m.mes
         LEFT JOIN registro_servicio rs ON rs.estudiante_id = $1 AND rs.mes = m.mes AND rs.asistio_reunion
         LEFT JOIN usuario ru ON ru.id = rs.reunion_marcada_por
         ${unirCartaDelMes("$1", "m.mes")}
        -- Antes del ingreso no hay nada que seguir.
        WHERE alta.desde IS NULL OR m.mes >= alta.desde OR rs.id IS NOT NULL
        ORDER BY m.mes DESC`,
      [estudianteId],
    ),
    consultar<EtapaExpediente>(
      `SELECT et.estado_anterior::text AS estado_anterior, et.estado_nuevo::text AS estado_nuevo,
              et.motivo, u.nombre AS por, et.creado_en::text AS cuando
         FROM estudiante_etapa et
         LEFT JOIN usuario u ON u.id = et.usuario_id
        WHERE et.estudiante_id = $1
        ORDER BY et.creado_en DESC, et.id DESC`,
      [estudianteId],
    ),
    consultarUna<{ cuando: string }>(
      `SELECT min(creado_en)::date::text AS cuando
         FROM estudiante_etapa
        WHERE estudiante_id = $1 AND estado_nuevo = 'graduado'`,
      [estudianteId],
    ),
    consultar<AsignacionPatrocinio>(
      `SELECT a.id, a.patrocinador_id, p.nombre AS patrocinador, p.pais, p.idioma,
              a.monto::float8 AS monto, a.fecha_inicio::text AS desde, a.fecha_fin::text AS hasta,
              (a.estado = 'activo') AS activa
         FROM asignacion_beca a
         JOIN patrocinador p ON p.id = a.patrocinador_id
        WHERE a.estudiante_id = $1
        ORDER BY (a.estado = 'activo') DESC, a.fecha_inicio DESC`,
      [estudianteId],
    ),
  ]);

  return { meses, etapas, graduadoEl: graduado?.cuando ?? null, asignaciones };
}
