import { consultar, consultarUna } from "@/lib/db";
import {
  minutosActualesRD,
  siguienteHorario,
  SQL_HOY_RD,
  type InvitadoInscrito,
  type PasajeroViaje,
  type TransporteHorario,
  type TransporteIncidencia,
  type TransporteInscripcionRecurrente,
  type TransporteParada,
  type TransporteRuta,
  type TransporteViaje,
} from "@/lib/transporte";

import { ORDEN_RECURRENTE, SQL_ORDEN_PUNTUAL, SQL_SIGUE_VIAJANDO } from "./reglas";

/** Un pasajero en la lista del chofer. Si por el formulario público se pidió otra parada, viaja aparte para enseñar las dos. */
export type PasajeroEnLista = PasajeroViaje & { otra_abordaje: string | null; otra_destino: string | null };

/**
 * Columnas del viaje con su horario, chofer y parada actual. Una sola fuente:
 * antes el mismo SELECT estaba copiado cinco veces y se desalineaba.
 */
const SELECT_VIAJE = `
  SELECT v.id,
         v.horario_id,
         h.nombre AS horario_nombre,
         to_char(h.hora_salida, 'HH24:MI') AS hora_salida,
         v.chofer_id,
         u.nombre AS chofer_nombre,
         to_char(v.fecha, 'YYYY-MM-DD') AS fecha,
         v.estado,
         v.lat_actual::float AS lat_actual,
         v.lng_actual::float AS lng_actual,
         v.rumbo::float AS rumbo,
         v.velocidad_kmh::float AS velocidad_kmh,
         v.parada_actual_id,
         p.nombre AS parada_actual_nombre,
         to_char(v.iniciado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') AS iniciado_en,
         to_char(v.finalizado_en AT TIME ZONE 'America/Santo_Domingo', 'YYYY-MM-DD HH24:MI') AS finalizado_en
    FROM transporte_viaje v
    JOIN transporte_horario h ON h.id = v.horario_id
    JOIN usuario u ON u.id = v.chofer_id
    LEFT JOIN transporte_parada p ON p.id = v.parada_actual_id`;

const SELECT_PARADA = `
  SELECT p.id, p.ruta_id, p.orden, p.nombre, p.referencia,
         p.lat::float AS lat, p.lng::float AS lng, p.minutos_estimados
    FROM transporte_parada p`;

/** Incidencias de un viaje, la más reciente primero. */
async function incidenciasDelViaje(
  viajeId: string,
): Promise<TransporteIncidencia[]> {
  return consultar<TransporteIncidencia>(
    `SELECT i.id, i.viaje_id, i.chofer_id, u.nombre AS chofer_nombre,
            i.tipo, i.descripcion, i.lat::float AS lat, i.lng::float AS lng,
            to_char(i.creado_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS creado_en
       FROM transporte_incidencia i
       JOIN usuario u ON u.id = i.chofer_id
      WHERE i.viaje_id = $1
      ORDER BY i.creado_en DESC`,
    [viajeId],
  );
}

/** Paradas de la ruta que recorre un horario, en orden de paso. */
async function paradasDelHorario(
  horarioId: string,
): Promise<TransporteParada[]> {
  return consultar<TransporteParada>(
    `${SELECT_PARADA}
       JOIN transporte_horario h ON h.ruta_id = p.ruta_id
      WHERE h.id = $1
      ORDER BY p.orden ASC`,
    [horarioId],
  );
}

/**
 * Todas las rutas activas con sus paradas ordenadas. Primero las que tienen
 * turnos: las páginas toman `rutas[0]` para el mapa y los formularios, y por
 * orden alfabético salía la ruta inversa, que no tiene horarios; el estudiante
 * se inscribía con paradas de una ruta que la guagua no recorre.
 */
export async function listarRutasConParadas(): Promise<
  (TransporteRuta & { paradas: TransporteParada[] })[]
> {
  const rutas = await consultar<TransporteRuta>(
    `SELECT r.id, r.codigo, r.nombre, r.descripcion, r.sentido, r.activo
       FROM transporte_ruta r
      WHERE r.activo = true
      ORDER BY EXISTS (
                 SELECT 1 FROM transporte_horario h
                  WHERE h.ruta_id = r.id AND h.activo = true
               ) DESC,
               r.nombre`,
  );

  if (rutas.length === 0) return [];

  const paradas = await consultar<TransporteParada>(
    `${SELECT_PARADA}
      ORDER BY p.ruta_id, p.orden ASC`,
  );

  return rutas.map((ruta) => ({
    ...ruta,
    paradas: paradas.filter((p) => p.ruta_id === ruta.id),
  }));
}

/**
 * Los horarios oficiales fijos de transporte con su ruta.
 */
export async function listarHorariosTransporte(): Promise<TransporteHorario[]> {
  return consultar<TransporteHorario>(
    `SELECT h.id,
            h.codigo,
            h.nombre,
            to_char(h.hora_salida, 'HH24:MI') AS hora_salida,
            to_char(h.hora_llegada_estimada, 'HH24:MI') AS hora_llegada_estimada,
            h.ruta_id,
            r.nombre AS ruta_nombre,
            h.orden,
            h.activo
       FROM transporte_horario h
       JOIN transporte_ruta r ON r.id = h.ruta_id
      WHERE h.activo = true
      ORDER BY h.orden ASC, h.hora_salida ASC`,
  );
}

/**
 * Un viaje por id, con incidencias y paradas. La API de rastreo y la vista en
 * vivo comparten esta consulta para que el mapa lea siempre lo mismo.
 */
export async function obtenerViajePorId(
  viajeId: string,
): Promise<(TransporteViaje & { paradas: TransporteParada[] }) | null> {
  const viaje = await consultarUna<TransporteViaje>(
    `${SELECT_VIAJE} WHERE v.id = $1`,
    [viajeId],
  );
  if (!viaje) return null;

  const [incidencias, paradas, recorrido] = await Promise.all([
    incidenciasDelViaje(viaje.id),
    paradasDelHorario(viaje.horario_id),
    recorridoDelViaje(viaje.id),
  ]);

  return { ...viaje, incidencias, paradas, recorrido };
}

/**
 * El viaje que se está haciendo hoy (en curso o averiado) o, si no hay,
 * el último movimiento del día. Alimenta la vista en vivo y la puerta pública.
 */
export async function obtenerViajeEnVivo(): Promise<
  (TransporteViaje & { paradas: TransporteParada[] }) | null
> {
  const activo = await consultarUna<{ id: string }>(
    `SELECT v.id
       FROM transporte_viaje v
      WHERE v.fecha = ${SQL_HOY_RD}
        AND v.estado IN ('en_curso', 'averiado')
      ORDER BY v.iniciado_en DESC NULLS LAST
      LIMIT 1`,
  );

  const id =
    activo?.id ??
    (
      await consultarUna<{ id: string }>(
        `SELECT v.id
           FROM transporte_viaje v
          WHERE v.fecha = ${SQL_HOY_RD}
          ORDER BY v.actualizado_en DESC
          LIMIT 1`,
      )
    )?.id;

  return id ? obtenerViajePorId(id) : null;
}

/**
 * Coordenadas de la vivienda del estudiante (si su expediente las tiene
 * registradas en `perfil_vivienda`), para señalar su casa en el mapa de rutas.
 */
export async function viviendaEstudiante(
  estudianteId: string | null,
): Promise<{ lat: number; lng: number; direccion: string | null } | null> {
  if (!estudianteId) return null;

  return consultarUna<{ lat: number; lng: number; direccion: string | null }>(
    `SELECT latitud::float8 AS lat,
            longitud::float8 AS lng,
            coalesce(NULLIF(sector, ''), NULLIF(comunidad, ''), NULLIF(direccion, '')) AS direccion
       FROM public.perfil_vivienda
      WHERE estudiante_id = $1
        AND latitud IS NOT NULL
        AND longitud IS NOT NULL`,
    [estudianteId],
  );
}

/**
 * La inscripción semanal recurrente de un estudiante.
 */
export async function obtenerInscripcionesRecurrentesEstudiante(
  estudianteId: string | null,
): Promise<TransporteInscripcionRecurrente[]> {
  if (!estudianteId) return [];

  return consultar<TransporteInscripcionRecurrente>(
    `SELECT r.id,
            r.estudiante_id,
            r.horario_id,
            h.codigo AS horario_codigo,
            h.nombre AS horario_nombre,
            to_char(h.hora_salida, 'HH24:MI') AS hora_salida,
            r.dia_semana,
            r.parada_abordaje_id,
            pa.nombre AS parada_abordaje_nombre,
            r.parada_destino_id,
            pd.nombre AS parada_destino_nombre,
            r.activo
       FROM transporte_inscripcion_recurrente r
       JOIN transporte_horario h ON h.id = r.horario_id
       JOIN transporte_parada pa ON pa.id = r.parada_abordaje_id
       JOIN transporte_parada pd ON pd.id = r.parada_destino_id
      WHERE r.estudiante_id = $1
        AND r.activo = true
      ORDER BY r.dia_semana ASC, h.hora_salida ASC`,
    [estudianteId],
  );
}

/**
 * Estado del chofer para su portal: viaje en curso, turno sugerido,
 * pasajeros y paradas del turno.
 */
export async function obtenerEstadoChofer(choferId: string): Promise<{
  viajeActivo: TransporteViaje | null;
  horarioSugerido: TransporteHorario | null;
  horariosDisponibles: TransporteHorario[];
  pasajerosHoy: PasajeroEnLista[];
  paradasDisponibles: TransporteParada[];
  /** Horarios que este chofer ya completó hoy. */
  hechosHoy: string[];
}> {
  const [viajeActivo, horariosDisponibles, hechos] = await Promise.all([
    consultarUna<TransporteViaje>(
      `${SELECT_VIAJE}
        WHERE v.chofer_id = $1
          AND v.fecha = ${SQL_HOY_RD}
          AND v.estado IN ('en_curso', 'averiado')
        ORDER BY v.iniciado_en DESC
        LIMIT 1`,
      [choferId],
    ),
    listarHorariosTransporte(),
    consultar<{ id: string }>(
      `SELECT DISTINCT horario_id AS id FROM transporte_viaje
        WHERE chofer_id = $1 AND fecha = ${SQL_HOY_RD} AND estado = 'completado'`,
      [choferId],
    ),
  ]);
  const hechosHoy = hechos.map((h) => h.id);

  if (viajeActivo) {
    viajeActivo.incidencias = await incidenciasDelViaje(viajeActivo.id);
  }

  const horarioSugerido = viajeActivo
    ? (horariosDisponibles.find((h) => h.id === viajeActivo.horario_id) ?? null)
    : siguienteHorario(horariosDisponibles, hechosHoy, minutosActualesRD());

  const horarioId = viajeActivo?.horario_id ?? horarioSugerido?.id ?? null;

  const [pasajerosHoy, paradasDisponibles] = horarioId
    ? await Promise.all([
        obtenerPasajerosHorario(horarioId),
        paradasDelHorario(horarioId),
      ])
    : [[], []];

  return {
    viajeActivo,
    horarioSugerido,
    horariosDisponibles,
    pasajerosHoy,
    paradasDisponibles,
    hechosHoy,
  };
}

/**
 * Pasajeros convocados a un horario en una fecha (hoy por defecto): los
 * recurrentes del día de la semana más los puntuales de ese día, sin repetir
 * a quien está en ambas listas (`reglas.ts` dice cuál manda). A un estudiante se
 * le nombra siempre como en su expediente.
 */
export async function obtenerPasajerosHorario(
  horarioId: string,
  fecha?: string,
): Promise<PasajeroEnLista[]> {
  // $2 nulo = hoy en La Vega; así la fecha viaja siempre como parámetro.
  return consultar<PasajeroEnLista>(
    `WITH dia AS (
       SELECT COALESCE($2::date, ${SQL_HOY_RD}) AS fecha
     ),
     combinados AS (
       SELECT r.id::text AS id,
              COALESCE(r.estudiante_id::text, r.id::text) AS clave_dedup,
              e.nombre,
              COALESCE(e.cedula, e.telefono) AS matricula_o_telefono,
              'recurrente' AS tipo,
              ${ORDEN_RECURRENTE} AS orden_fila,
              false AS publica,
              pa.nombre AS parada_abordaje_nombre,
              pd.nombre AS parada_destino_nombre,
              EXISTS (SELECT 1 FROM transporte_pasajero_dia s
                       WHERE s.fecha = dia.fecha AND s.horario_id = r.horario_id
                         AND s.clave = r.estudiante_id::text AND s.abordo_en IS NOT NULL) AS presente
         FROM transporte_inscripcion_recurrente r
         JOIN estudiante e ON e.id = r.estudiante_id
         JOIN transporte_parada pa ON pa.id = r.parada_abordaje_id
         JOIN transporte_parada pd ON pd.id = r.parada_destino_id
         CROSS JOIN dia
        WHERE r.horario_id = $1
          AND r.activo = true
          AND ${SQL_SIGUE_VIAJANDO}
          AND r.dia_semana = EXTRACT(ISODOW FROM dia.fecha)::smallint

       UNION ALL

       SELECT d.id::text,
              COALESCE(d.estudiante_id::text, d.id::text),
              COALESCE(e.nombre, d.nombre_beneficiario),
              COALESCE(e.cedula, e.telefono, d.matricula_o_telefono),
              'diaria',
              ${SQL_ORDEN_PUNTUAL},
              d.via = 'publica',
              pa.nombre,
              pd.nombre,
              d.presente OR EXISTS (SELECT 1 FROM transporte_pasajero_dia s
                                     WHERE s.fecha = dia.fecha AND s.horario_id = d.horario_id
                                       AND s.clave = COALESCE(d.estudiante_id::text, d.id::text)
                                       AND s.abordo_en IS NOT NULL)
         FROM transporte_inscripcion_diaria d
         LEFT JOIN estudiante e ON e.id = d.estudiante_id
         JOIN transporte_parada pa ON pa.id = d.parada_abordaje_id
         JOIN transporte_parada pd ON pd.id = d.parada_destino_id
         CROSS JOIN dia
        WHERE d.horario_id = $1
          AND d.fecha = dia.fecha
     )
     SELECT id, clave_dedup AS clave, nombre, matricula_o_telefono, tipo,
            parada_abordaje_nombre, parada_destino_nombre, presente,
            otra.abordaje AS otra_abordaje, otra.destino AS otra_destino,
            EXISTS (SELECT 1 FROM transporte_pasajero_dia s CROSS JOIN dia
                     WHERE s.fecha = dia.fecha AND s.horario_id = $1 AND s.clave::text = clave_dedup AND s.salio_en IS NOT NULL) AS se_fue
       FROM (
         SELECT DISTINCT ON (clave_dedup) *
           FROM combinados
          ORDER BY clave_dedup, orden_fila, id
       ) sin_repetidos
       LEFT JOIN LATERAL (
         SELECT c.parada_abordaje_nombre AS abordaje, c.parada_destino_nombre AS destino
           FROM combinados c
          WHERE c.publica AND c.clave_dedup = sin_repetidos.clave_dedup
            AND (c.parada_abordaje_nombre, c.parada_destino_nombre)
                IS DISTINCT FROM (sin_repetidos.parada_abordaje_nombre, sin_repetidos.parada_destino_nombre)
          ORDER BY c.id
          LIMIT 1
       ) otra ON true
      ORDER BY nombre ASC`,
    [horarioId, fecha ?? null],
  );
}

/**
 * Las personas que este usuario inscribió, de hoy en adelante. Sirve para que
 * el estudiante vea a quién anotó y pueda quitarlo si cambia el plan.
 */
export async function invitadosDeUsuario(
  usuarioId: string,
): Promise<InvitadoInscrito[]> {
  return consultar<InvitadoInscrito>(
    `SELECT d.id::text AS id,
            to_char(d.fecha, 'YYYY-MM-DD') AS fecha,
            d.nombre_beneficiario AS nombre,
            h.nombre AS horario_nombre,
            to_char(h.hora_salida, 'HH24:MI') AS hora_salida,
            pa.nombre AS parada_abordaje_nombre,
            pd.nombre AS parada_destino_nombre
       FROM transporte_inscripcion_diaria d
       JOIN transporte_horario h ON h.id = d.horario_id
       JOIN transporte_parada pa ON pa.id = d.parada_abordaje_id
       JOIN transporte_parada pd ON pd.id = d.parada_destino_id
      WHERE d.inscrito_por = $1
        AND d.via = 'estudiante'
        AND d.fecha >= ${SQL_HOY_RD}
      ORDER BY d.fecha, h.hora_salida, d.nombre_beneficiario`,
    [usuarioId],
  );
}

/**
 * Recorrido real de un viaje, en orden. Se limita a los últimos puntos porque
 * el mapa lo sondea cada 4 s y un viaje largo acumula miles.
 */
export async function recorridoDelViaje(
  viajeId: string,
  limite = 1500,
): Promise<[number, number][]> {
  const filas = await consultar<{ lat: number; lng: number }>(
    `SELECT lat, lng FROM (
       SELECT lat::float8 AS lat, lng::float8 AS lng, registrado_en
         FROM transporte_posicion
        WHERE viaje_id = $1
        ORDER BY registrado_en DESC
        LIMIT $2
     ) ultimos
     ORDER BY registrado_en`,
    [viajeId, limite],
  );
  return filas.map((f) => [f.lat, f.lng]);
}

export type TurnoConConteoAdmin = TransporteHorario & {
  pasajeros_hoy: number;
  viaje_hoy_estado: string | null;
  chofer_hoy_nombre: string | null;
};

export type IncidenciaAdminTransporte = TransporteIncidencia & {
  fecha: string;
  horario_nombre: string;
};

/**
 * Datos completos para el módulo administrativo de transporte
 * (`/operaciones/transporte`, permiso `transporte.gestionar`).
 */
export async function obtenerResumenAdminTransporte(): Promise<{
  turnos: TurnoConConteoAdmin[];
  pasajerosPorHorario: Record<string, PasajeroEnLista[]>;
  incidenciasRecientes: IncidenciaAdminTransporte[];
}> {
  const [horarios, viajesHoy, incidenciasRecientes] = await Promise.all([
    consultar<TransporteHorario>(
      `SELECT h.id,
              h.codigo,
              h.nombre,
              to_char(h.hora_salida, 'HH24:MI') AS hora_salida,
              to_char(h.hora_llegada_estimada, 'HH24:MI') AS hora_llegada_estimada,
              h.ruta_id,
              r.nombre AS ruta_nombre,
              h.orden,
              h.activo
         FROM transporte_horario h
         JOIN transporte_ruta r ON r.id = h.ruta_id
        ORDER BY h.orden ASC, h.hora_salida ASC`,
    ),
    consultar<{
      horario_id: string;
      estado: string;
      chofer_nombre: string;
    }>(
      `SELECT DISTINCT ON (v.horario_id)
              v.horario_id,
              v.estado,
              u.nombre AS chofer_nombre
         FROM transporte_viaje v
         JOIN usuario u ON u.id = v.chofer_id
        WHERE v.fecha = ${SQL_HOY_RD}
        ORDER BY v.horario_id, v.actualizado_en DESC`,
    ),
    consultar<IncidenciaAdminTransporte>(
      `SELECT i.id,
              i.viaje_id,
              i.chofer_id,
              u.nombre AS chofer_nombre,
              i.tipo,
              i.descripcion,
              i.lat::float AS lat,
              i.lng::float AS lng,
              to_char(i.creado_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS creado_en,
              to_char(v.fecha, 'YYYY-MM-DD') AS fecha,
              h.nombre AS horario_nombre
         FROM transporte_incidencia i
         JOIN transporte_viaje v ON v.id = i.viaje_id
         JOIN transporte_horario h ON h.id = v.horario_id
         JOIN usuario u ON u.id = i.chofer_id
        ORDER BY i.creado_en DESC
        LIMIT 15`,
    ),
  ]);

  const listas = await Promise.all(
    horarios.map(async (h) => [h.id, await obtenerPasajerosHorario(h.id)] as const),
  );
  const pasajerosPorHorario = Object.fromEntries(listas);

  const turnos: TurnoConConteoAdmin[] = horarios.map((h) => {
    const viaje = viajesHoy.find((v) => v.horario_id === h.id);
    return {
      ...h,
      pasajeros_hoy: (pasajerosPorHorario[h.id] ?? []).length,
      viaje_hoy_estado: viaje?.estado ?? null,
      chofer_hoy_nombre: viaje?.chofer_nombre ?? null,
    };
  });

  return { turnos, pasajerosPorHorario, incidenciasRecientes };
}
