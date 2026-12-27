import { consultar, consultarUna } from "@/lib/db";
import type { EstadoCarta } from "@/lib/correos-patrocinador";
import type { SituacionReunion } from "@/lib/servicio-mensual";
import { nombreDistinguible } from "@/server/estudiantes/homonimos";

/**
 * Servicio comunitario y reunión mensual: la planilla del mes.
 *
 * Una fila por estudiante activo y por mes, en `registro_servicio`, con
 * `UNIQUE (estudiante_id, mes)`. Ese índice es el que permite que la pantalla
 * escriba con un `ON CONFLICT ... DO UPDATE` y no tenga que preguntar antes si
 * la fila existe: marcar una casilla es una sola escritura, no dos viajes.
 *
 * LA FILA SE CREA AL MARCAR, NO ANTES. No se rellena la tabla con un registro
 * en blanco por cada estudiante y cada mes: "no marcado" y "marcado que no"
 * son lo mismo aquí —no hizo el servicio— y crear filas vacías por adelantado
 * llenaría la tabla de datos que no dicen nada. La planilla une por LEFT JOIN
 * y enseña sin marcar lo que no tiene fila.
 *
 * El mes va como TEXT `YYYY-MM`, que es lo que guarda la columna. Ordena solo
 * y se compara sin convertir.
 */

export type FilaServicio = {
  estudiante_id: string;
  nombre: string;
  programa: string | null;
  tipo: string;
  hizo_servicio: boolean;
  asistio_reunion: boolean;
  servicio_excusado: boolean;
  reunion_excusada: boolean;
  /** La misma en toda la planilla: dice si la reunión del mes ya se celebró. */
  reunion_situacion: SituacionReunion;
  /** Número del grupo (cohorte); `null` = sin asignar. */
  grupo: number | null;
  notas: string | null;
  /** Carta mensual al patrocinador, DERIVADA de `correo_patrocinador` (nadie la marca a mano). */
  correo: EstadoCarta;
};

/**
 * La planilla de un mes: TODOS los estudiantes activos, marcados o no.
 *
 * Salen todos y no solo los que tienen registro, porque la pantalla es una
 * lista de asistencia: lo que hay que ver es quién falta por marcar, y una
 * consulta que solo devolviera lo ya marcado enseñaría justo lo contrario.
 *
 * Con `estudianteId`, solo su fila: el estudiante ve el mismo estado que Administración, sin otra regla aparte.
 */
export async function planillaDelMes(mes: string, estudianteId: string | null = null): Promise<FilaServicio[]> {
  return consultar<FilaServicio>(
    `SELECT e.id AS estudiante_id,
            e.nombre,
            coalesce((SELECT ca.nombre FROM carrera ca WHERE ca.id = e.carrera_id), e.programa) AS programa,
            e.tipo::text AS tipo,
            coalesce(r.hizo_servicio, FALSE)   AS hizo_servicio,
            coalesce(r.asistio_reunion, FALSE) AS asistio_reunion,
            coalesce(cm.servicio_excusado, FALSE) AS servicio_excusado,
            coalesce(cm.reunion_excusada, FALSE)  AS reunion_excusada,
            s.reunion_situacion,
            e.grupo::int AS grupo,
            r.notas,
            CASE
              WHEN NOT EXISTS (SELECT 1 FROM asignacion_beca a
                                WHERE a.estudiante_id = e.id AND a.estado = 'activo')
                THEN 'no_aplica'
              WHEN c.ok   THEN 'cumplio'
              WHEN c.rev  THEN 'en_revision'
              WHEN c.tarde THEN 'tardia'
              ELSE 'no_envio'
            END AS correo
       FROM estudiante e
      CROSS JOIN (SELECT public.situacion_reunion_mensual($1) AS reunion_situacion OFFSET 0) s
       LEFT JOIN registro_servicio r
              ON r.estudiante_id = e.id AND r.mes = $1
       LEFT JOIN cumplimiento_mensual cm
              ON cm.estudiante_id = e.id AND cm.mes = $1
       LEFT JOIN LATERAL (
              SELECT bool_or(estado = 'reenviado' AND a_tiempo)               AS ok,
                     bool_or(estado = 'retenido'  AND a_tiempo)               AS rev,
                     bool_or(estado IN ('reenviado', 'retenido') AND NOT a_tiempo) AS tarde
                FROM correo_patrocinador
               WHERE estudiante_id = e.id AND mes = $1) c ON TRUE
      WHERE e.estado = 'activo' AND e.tipo = 'becado'
        AND ($2::uuid IS NULL OR e.id = $2::uuid)
      ORDER BY e.grupo NULLS LAST, e.nombre`,
    [mes, estudianteId],
  );
}

/**
 * Los becados a los que Administración les pone su grupo (el ciclo de la Academia de Liderazgo en que entraron). Incluye
 * a quienes la están cursando, que aún no salen en la planilla; los graduados conservan el suyo y ya no aparecen.
 */
export async function becadosConGrupo(): Promise<{ id: string; nombre: string; grupo: number | null }[]> {
  return consultar(
    `SELECT id, ${nombreDistinguible("estudiante")} AS nombre, grupo::int AS grupo
       FROM estudiante
      WHERE tipo = 'becado' AND estado::text IN ('activo', 'academia_liderazgo', 'standby_tecnico', 'suspendido')
      ORDER BY estudiante.grupo NULLS FIRST, estudiante.nombre`,
  );
}

export type ResumenServicio = {
  total: number;
  con_servicio: number;
  con_reunion: number;
  /** El mes actual según la BASE, en `YYYY-MM`. */
  mes_actual: string;
};

/**
 * Las cifras del mes.
 *
 * `mes_actual` sale de la base y no de `new Date()`: es el valor por omisión
 * del selector, y con la zona horaria del proceso un despliegue en otro huso
 * abriría la planilla del mes equivocado el día 1.
 */
export async function resumenDelMes(mes: string): Promise<ResumenServicio> {
  const fila = await consultarUna<ResumenServicio>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE coalesce(r.hizo_servicio, FALSE))::int   AS con_servicio,
            count(*) FILTER (WHERE coalesce(r.asistio_reunion, FALSE))::int AS con_reunion,
            (SELECT to_char((now() AT TIME ZONE 'America/Santo_Domingo')::date, 'YYYY-MM')) AS mes_actual
       FROM estudiante e
       LEFT JOIN registro_servicio r
              ON r.estudiante_id = e.id AND r.mes = $1
      WHERE e.estado = 'activo' AND e.tipo = 'becado'`,
    [mes],
  );

  return fila ?? { total: 0, con_servicio: 0, con_reunion: 0, mes_actual: "" };
}

/**
 * Los doce meses hasta el actual, del más reciente al más antiguo.
 *
 * Se generan en SQL con `generate_series` en vez de en JavaScript por lo mismo
 * de siempre: el mes actual lo decide la base. Doce es lo que pide la guía y
 * cubre el año lectivo completo.
 */
export async function ultimosDoceMeses(): Promise<string[]> {
  const filas = await consultar<{ mes: string }>(
    `SELECT to_char(fecha, 'YYYY-MM') AS mes
       FROM generate_series(
              date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date) - INTERVAL '11 months',
              date_trunc('month', (now() AT TIME ZONE 'America/Santo_Domingo')::date),
              INTERVAL '1 month'
            ) AS fecha
      ORDER BY fecha DESC`,
  );

  return filas.map((fila) => fila.mes);
}
