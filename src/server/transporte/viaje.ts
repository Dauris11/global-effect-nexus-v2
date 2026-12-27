import type { PoolClient } from "pg";

import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { SQL_HOY_RD, type TipoIncidenciaTransporte } from "@/lib/transporte";

import { SQL_SIGUE_VIAJANDO, SQL_VIAJE_DE_HOY_ABIERTO } from "./reglas";

/**
 * Abre el viaje de hoy, o devuelve el que ya estaba: en curso, o terminado por error. `nuevo` dice si hay que avisar a
 * los estudiantes. Aparte de las acciones para poder probarlo contra la base (`scripts/probar-viaje-chofer-bd.ts`).
 */
export async function abrirViaje(
  choferId: string,
  datos: { horarioId: string; lat?: number; lng?: number; odometro?: number | null },
): Promise<{ id: string; horario_id: string; nuevo: boolean }> {
  return enTransaccion(async (cliente) => {
    // Dos toques seguidos con mala señal no pueden abrir dos viajes.
    await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('viaje:' || $1))`, [choferId]);
    const existente = await cliente.query<{ id: string; horario_id: string }>(
      `SELECT id, horario_id FROM transporte_viaje
        WHERE chofer_id = $1 AND fecha = ${SQL_HOY_RD} AND estado = 'en_curso'
        LIMIT 1`,
      [choferId],
    );

    if (existente.rows[0]?.id) return { ...existente.rows[0], nuevo: false };

    // Terminado por error: se retoma el mismo viaje, sin duplicarlo ni avisar otra vez a los estudiantes.
    const retomado = await cliente.query<{ id: string; horario_id: string }>(
      `UPDATE transporte_viaje
          SET estado = 'en_curso', finalizado_en = NULL, actualizado_en = now()
        WHERE id = (SELECT id FROM transporte_viaje
                     WHERE chofer_id = $1 AND horario_id = $2 AND fecha = ${SQL_HOY_RD} AND estado = 'completado'
                     ORDER BY finalizado_en DESC LIMIT 1)
        RETURNING id, horario_id`,
      [choferId, datos.horarioId],
    );

    if (retomado.rows[0]) return { ...retomado.rows[0], nuevo: false };

    const res = await cliente.query<{ id: string; horario_id: string }>(
      `INSERT INTO transporte_viaje
         (horario_id, chofer_id, fecha, estado, lat_actual, lng_actual, iniciado_en, odometro_inicio)
       VALUES ($1, $2, ${SQL_HOY_RD}, 'en_curso', $3, $4, now(), $5)
       RETURNING id, horario_id`,
      [datos.horarioId, choferId, datos.lat ?? null, datos.lng ?? null, datos.odometro ?? null],
    );

    return { ...res.rows[0], nuevo: true };
  });
}

/** Guarda la posición de la guagua. Nulo si el viaje no es de este chofer, no es de hoy o ya se cerró. */
export async function guardarPosicion(
  choferId: string,
  datos: { viajeId: string; lat: number; lng: number; rumbo?: number; velocidadKmh?: number; paradaActualId?: string | null },
): Promise<{ id: string } | null> {
  return consultarUna<{ id: string }>(
    `UPDATE transporte_viaje v
        SET lat_actual = $2,
            lng_actual = $3,
            rumbo = COALESCE($4, rumbo),
            velocidad_kmh = COALESCE($5, velocidad_kmh),
            parada_actual_id = COALESCE($6, parada_actual_id),
            actualizado_en = now()
      WHERE v.id = $1 AND v.chofer_id = $7 AND ${SQL_VIAJE_DE_HOY_ABIERTO}
      RETURNING v.id`,
    [datos.viajeId, datos.lat, datos.lng, datos.rumbo ?? 0, datos.velocidadKmh ?? 0, datos.paradaActualId ?? null, choferId],
  );
}

/** Marca a mano la parada actual, con las mismas condiciones que la posición. */
export async function marcarParada(choferId: string, viajeId: string, paradaId: string): Promise<boolean> {
  const fila = await consultarUna<{ id: string }>(
    `UPDATE transporte_viaje v
        SET parada_actual_id = p.id,
            lat_actual = COALESCE(v.lat_actual, p.lat),
            lng_actual = COALESCE(v.lng_actual, p.lng),
            actualizado_en = now()
       FROM transporte_parada p
      WHERE v.id = $1 AND v.chofer_id = $2 AND p.id = $3 AND ${SQL_VIAJE_DE_HOY_ABIERTO}
      RETURNING v.id`,
    [viajeId, choferId, paradaId],
  );

  return Boolean(fila);
}

/** Anota la incidencia y avisa a los convocados de hoy a ese turno. `false` si el viaje no es suyo, de hoy y abierto. */
export async function guardarIncidencia(
  cliente: PoolClient,
  choferId: string,
  datos: { viajeId: string; tipo: TipoIncidenciaTransporte; descripcion: string; lat?: number; lng?: number },
): Promise<boolean> {
  const viaje = await cliente.query<{ horario_id: string }>(
    `SELECT v.horario_id FROM transporte_viaje v WHERE v.id = $1 AND v.chofer_id = $2 AND ${SQL_VIAJE_DE_HOY_ABIERTO} FOR UPDATE`,
    [datos.viajeId, choferId],
  );
  const horarioId = viaje.rows[0]?.horario_id;
  if (!horarioId) return false;

  await cliente.query(
    `INSERT INTO transporte_incidencia
       (viaje_id, chofer_id, tipo, descripcion, lat, lng)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      datos.viajeId,
      choferId,
      datos.tipo,
      datos.descripcion,
      datos.lat ?? null,
      datos.lng ?? null,
    ],
  );

  if (datos.tipo === "averia_mecanica") {
    await cliente.query(
      `UPDATE transporte_viaje
          SET estado = 'averiado', actualizado_en = now()
        WHERE id = $1`,
      [datos.viajeId],
    );
  }

  const titulo =
    datos.tipo === "averia_mecanica"
      ? "Aviso de transporte: avería técnica"
      : "Aviso de transporte: incidencia en ruta";

  await cliente.query(
    `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
     SELECT DISTINCT convocados.usuario_id, $1, $2, 'alerta', '/portal/estudiante/transporte'
       FROM (
         SELECT e.usuario_id
           FROM transporte_inscripcion_recurrente r
           JOIN estudiante e ON e.id = r.estudiante_id
          WHERE r.horario_id = $3
            AND r.activo = true
            AND ${SQL_SIGUE_VIAJANDO}
            AND r.dia_semana = EXTRACT(ISODOW FROM ${SQL_HOY_RD})::smallint
         -- Los anotados solo para hoy también van en la guagua: antes la
         -- alerta llegaba únicamente a los de horario semanal.
         UNION
         SELECT e.usuario_id
           FROM transporte_inscripcion_diaria d
           JOIN estudiante e ON e.id = d.estudiante_id
          WHERE d.horario_id = $3
            AND d.fecha = ${SQL_HOY_RD}
         UNION
         SELECT d.inscrito_por
           FROM transporte_inscripcion_diaria d
          WHERE d.horario_id = $3
            AND d.fecha = ${SQL_HOY_RD}
            AND d.via = 'estudiante'
       ) convocados
      WHERE convocados.usuario_id IS NOT NULL`,
    [titulo, datos.descripcion, horarioId],
  );

  return true;
}

export type ViajeSinCerrar = { id: string; viaje: string; fecha: string; chofer: string };

/** Viajes de días pasados que nadie terminó: los de un chofer o, con `null`, los de todos. */
export async function viajesViejosAbiertos(choferId: string | null): Promise<ViajeSinCerrar[]> {
  return consultar<ViajeSinCerrar>(
    `SELECT v.id, h.nombre AS viaje, to_char(v.fecha, 'YYYY-MM-DD') AS fecha, u.nombre AS chofer
       FROM transporte_viaje v JOIN transporte_horario h ON h.id = v.horario_id JOIN usuario u ON u.id = v.chofer_id
      WHERE v.fecha < ${SQL_HOY_RD} AND v.estado IN ('en_curso', 'averiado') AND ($1::uuid IS NULL OR v.chofer_id = $1::uuid)
      ORDER BY v.fecha, h.orden
      LIMIT 50`,
    [choferId],
  );
}

/** La hora de cierre es la de su última señal: poner la de ahora diría que el viaje duró días. */
export async function cerrarViajeViejo(viajeId: string, usuarioId: string, gestiona: boolean): Promise<boolean> {
  const fila = await consultarUna<{ id: string }>(
    `UPDATE transporte_viaje
        SET estado = 'completado', finalizado_en = coalesce(actualizado_en, iniciado_en, now())
      WHERE id = $1 AND fecha < ${SQL_HOY_RD} AND estado IN ('en_curso', 'averiado') AND (chofer_id = $2 OR $3::boolean)
      RETURNING id`,
    [viajeId, usuarioId, gestiona],
  );

  return Boolean(fila);
}
