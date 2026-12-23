"use server";

import { marcarAbordajeEnBase } from "./abordaje";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { ipDeCabeceras, permitirFrecuencia } from "@/lib/frecuencia";
import {
  fechaHoyRD,
  SQL_HOY_RD,
  type PasajeroViaje,
  type TipoIncidenciaTransporte,
  type ViaInscripcion,
} from "@/lib/transporte";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { avisarArranque, avisarProgreso } from "./avisos";
import { obtenerPasajerosHorario } from "./consultas";
import { estadoDelViaje, puedeArrancar, revisarLlamado } from "./espera";
import { ultimoOdometro } from "./combustible";
import { SALTO_MAXIMO_KM } from "@/lib/combustible";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const TIPOS_INCIDENCIA: readonly TipoIncidenciaTransporte[] = [
  "averia_mecanica",
  "transito_pesado",
  "desvio_ruta",
  "accidente",
  "otro",
];

/** Refresca todas las pantallas que muestran el estado del transporte. */
function refrescarTransporte() {
  revalidatePath("/portal/chofer");
  revalidatePath("/portal/estudiante/transporte");
  revalidatePath("/operaciones/transporte");
  revalidatePath("/transporte");
}

/**
 * Guarda la configuración semanal recurrente del estudiante. Se hace una sola
 * vez para que no tenga que anotarse todos los días.
 */
export async function guardarInscripcionRecurrente(
  inscripciones: {
    horarioId: string;
    diaSemana: number;
    paradaAbordajeId: string;
    paradaDestinoId: string;
  }[],
): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirUsuario();
  const estudiante = await estudianteDeUsuario(usuario.id);

  if (!estudiante.id) {
    return { ok: false, mensaje: "estudiante_no_enlazado" };
  }

  // Un día con la misma parada de subida y bajada se rechaza entero en vez de
  // descartarse en silencio: antes el estudiante veía "guardado" y ese día
  // desaparecía de su horario y de la lista del chofer.
  if (inscripciones.some((i) => i.paradaAbordajeId === i.paradaDestinoId)) {
    return { ok: false, mensaje: "paradas_iguales" };
  }

  const validas = inscripciones.filter(
    (i) =>
      UUID.test(i.horarioId) &&
      UUID.test(i.paradaAbordajeId) &&
      UUID.test(i.paradaDestinoId) &&
      Number.isInteger(i.diaSemana) &&
      i.diaSemana >= 1 &&
      i.diaSemana <= 6,
  );
  if (validas.length !== inscripciones.length) {
    return { ok: false, mensaje: "datos_invalidos" };
  }

  try {
    await enTransaccion(async (cliente) => {
      // Reemplazo completo: lo que el estudiante ve en pantalla es lo que queda.
      await cliente.query(
        `DELETE FROM transporte_inscripcion_recurrente WHERE estudiante_id = $1`,
        [estudiante.id],
      );

      for (const item of validas) {
        await cliente.query(
          `INSERT INTO transporte_inscripcion_recurrente
             (estudiante_id, horario_id, dia_semana, parada_abordaje_id, parada_destino_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (estudiante_id, dia_semana, horario_id)
           DO UPDATE SET
             parada_abordaje_id = EXCLUDED.parada_abordaje_id,
             parada_destino_id = EXCLUDED.parada_destino_id,
             activo = true`,
          [
            estudiante.id,
            item.horarioId,
            item.diaSemana,
            item.paradaAbordajeId,
            item.paradaDestinoId,
          ],
        );
      }
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.horario_recurrente_guardado",
      entidad: "transporte_inscripcion_recurrente",
      datos: { cantidad: validas.length },
    });

    refrescarTransporte();
    return { ok: true };
  } catch (error) {
    console.error("[transporte] Error al guardar horario recurrente:", error);
    return { ok: false, mensaje: "error_servidor" };
  }
}

type DatosInscripcion = {
  horarioId: string;
  nombre: string;
  matriculaOTelefono?: string;
  paradaAbordajeId: string;
  paradaDestinoId: string;
  fecha?: string;
};

/** Máximo de personas que un estudiante puede inscribir por día. */
const TOPE_INVITADOS_POR_DIA = 8;

/**
 * Valida y guarda una inscripción de un día. Las tres vías (puerta pública,
 * estudiante e inscripción asistida) pasan por aquí, así que validan igual:
 * sin sesión no hay a quién pedirle cuentas, y con sesión tampoco se confía
 * en lo que llega del navegador.
 */
async function registrarInscripcionDiaria(
  datos: DatosInscripcion,
  via: ViaInscripcion,
  autorId: string | null,
): Promise<{ ok: boolean; mensaje?: string }> {
  const nombre = datos.nombre.trim();
  const contacto = datos.matriculaOTelefono?.trim() || null;
  const hoy = fechaHoyRD();

  if (
    nombre.length < 2 ||
    nombre.length > 120 ||
    (contacto && contacto.length > 40) ||
    !UUID.test(datos.horarioId) ||
    !UUID.test(datos.paradaAbordajeId) ||
    !UUID.test(datos.paradaDestinoId) ||
    (datos.fecha && !FECHA.test(datos.fecha))
  ) {
    return { ok: false, mensaje: "datos_invalidos" };
  }

  // Subir y bajar en la misma parada no es un viaje.
  if (datos.paradaAbordajeId === datos.paradaDestinoId) {
    return { ok: false, mensaje: "paradas_iguales" };
  }

  // Solo hoy o futuro: una fecha pasada no sirve y ensucia la lista.
  const fecha = datos.fecha && datos.fecha >= hoy ? datos.fecha : hoy;

  // De noche se puede inscribir uno a última hora, pero no después de que la guagua salió.
  if (fecha === hoy && (await estadoDelViaje(datos.horarioId)) !== "pendiente") {
    return { ok: false, mensaje: "viaje_salio" };
  }

  try {
    const resultado = await enTransaccion(async (cliente) => {
      if (via === "estudiante" && autorId) {
        const { rows } = await cliente.query<{ n: number }>(
          `SELECT count(*)::int AS n
             FROM transporte_inscripcion_diaria
            WHERE inscrito_por = $1 AND via = 'estudiante' AND fecha = $2::date`,
          [autorId, fecha],
        );
        if ((rows[0]?.n ?? 0) >= TOPE_INVITADOS_POR_DIA) return "tope" as const;
      }

      // Si el contacto coincide con un estudiante, el registro queda enlazado a él.
      let estudianteId: string | null = null;
      if (contacto) {
        const est = await cliente.query<{ id: string }>(
          `SELECT id FROM estudiante WHERE cedula = $1 OR telefono = $1 LIMIT 1`,
          [contacto],
        );
        estudianteId = est.rows[0]?.id ?? null;
      }

      await cliente.query(
        `INSERT INTO transporte_inscripcion_diaria
           (fecha, horario_id, estudiante_id, nombre_beneficiario, matricula_o_telefono,
            parada_abordaje_id, parada_destino_id, inscrito_por, via)
         VALUES ($1::date, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          fecha,
          datos.horarioId,
          estudianteId,
          nombre,
          contacto,
          datos.paradaAbordajeId,
          datos.paradaDestinoId,
          autorId,
          via,
        ],
      );
      return "ok" as const;
    });

    if (resultado === "tope") return { ok: false, mensaje: "tope_invitados" };

    // Quien se suma a última hora destraba el «todos listos»: si ya se había llamado al chofer, que espere.
    if (fecha === hoy) {
      await revisarLlamado(datos.horarioId).catch((error) =>
        console.error("[transporte] no se pudo revisar el llamado", error),
      );
    }

    revalidatePath("/transporte");
    revalidatePath("/portal/chofer");
    revalidatePath("/portal/estudiante/transporte");
    return { ok: true };
  } catch (error) {
    console.error("[transporte] Error al registrar inscripción:", error);
    return { ok: false, mensaje: "error_servidor" };
  }
}

/** Puerta pública `/transporte`: la única acción sin sesión, acotada por IP. */
export async function inscribirPuntualDiaria(
  datos: DatosInscripcion,
): Promise<{ ok: boolean; mensaje?: string }> {
  const cabeceras = await headers();
  const ip = ipDeCabeceras(cabeceras);
  if (!(await permitirFrecuencia(`transporte_publico:${ip}`, 12, 10 * 60_000))) {
    return { ok: false, mensaje: "tope_invitados" };
  }
  return registrarInscripcionDiaria(datos, "publica", null);
}

/**
 * El estudiante inscribe a otra persona (un familiar, un compañero). Queda
 * anotado a su nombre para que pueda verla y quitarla.
 */
export async function inscribirInvitado(
  datos: DatosInscripcion,
): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirUsuario();
  const res = await registrarInscripcionDiaria(datos, "estudiante", usuario.id);

  if (res.ok) {
    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.invitado_inscrito",
      entidad: "transporte_inscripcion_diaria",
      datos: { horarioId: datos.horarioId, fecha: datos.fecha ?? null },
    });
  }
  return res;
}

/**
 * El chofer o administración anota a quien no tiene internet y lo pidió por
 * teléfono o en persona. Solo quien opera o gestiona el transporte.
 */
export async function inscribirPasajeroAsistido(
  datos: DatosInscripcion,
): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirPermiso("transporte.operar");
  const res = await registrarInscripcionDiaria(datos, "asistida", usuario.id);

  if (res.ok) {
    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.pasajero_asistido",
      entidad: "transporte_inscripcion_diaria",
      datos: { horarioId: datos.horarioId, fecha: datos.fecha ?? null },
    });
  }
  return res;
}

/** El estudiante quita a un invitado suyo; no puede tocar los de otros. */
export async function quitarInvitado(
  inscripcionId: string,
): Promise<{ ok: boolean }> {
  const usuario = await requerirUsuario();
  if (!UUID.test(inscripcionId)) return { ok: false };

  const fila = await consultarUna<{ id: string }>(
    `DELETE FROM transporte_inscripcion_diaria
      WHERE id = $1 AND inscrito_por = $2 AND via = 'estudiante'
    RETURNING id`,
    [inscripcionId, usuario.id],
  );
  if (!fila) return { ok: false };

  refrescarTransporte();
  return { ok: true };
}

/**
 * El chofer inicia el viaje de su turno. Si ya tiene uno en curso hoy lo
 * retoma en lugar de abrir otro, para que recargar la página no duplique viajes.
 */
export async function iniciarViaje(datos: {
  horarioId: string;
  lat?: number;
  lng?: number;
  /** Odómetro al salir (opcional, 0211): solo sube y sin saltos absurdos. */
  odometro?: number | null;
}): Promise<{ ok: boolean; viajeId?: string; horarioId?: string; mensaje?: string }> {
  const usuario = await requerirPermiso("transporte.operar");

  if (!UUID.test(datos.horarioId)) {
    return { ok: false, mensaje: "datos_invalidos" };
  }
  if (!(await odometroValido(datos.odometro))) return { ok: false, mensaje: "odometro_invalido" };

  // El viaje de la noche no arranca hasta que todos marcaron «Terminé» (o se marcó que se fueron). No hay
  // salida forzada: decisión del usuario, 21 dic 2026. Retomar un viaje ya abierto no pasa por aquí.
  const abierto = await consultarUna<{ id: string }>(
    `SELECT id FROM transporte_viaje WHERE chofer_id = $1 AND fecha = ${SQL_HOY_RD} AND estado = 'en_curso' LIMIT 1`,
    [usuario.id],
  );
  if (!abierto && !(await puedeArrancar(datos.horarioId))) {
    return { ok: false, mensaje: "esperando_listos" };
  }

  try {
    const viaje = await enTransaccion(async (cliente) => {
      // Dos toques seguidos con mala señal no pueden abrir dos viajes.
      await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('viaje:' || $1))`, [usuario.id]);
      const existente = await cliente.query<{ id: string; horario_id: string }>(
        `SELECT id, horario_id FROM transporte_viaje
          WHERE chofer_id = $1 AND fecha = ${SQL_HOY_RD} AND estado = 'en_curso'
          LIMIT 1`,
        [usuario.id],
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
        [usuario.id, datos.horarioId],
      );

      if (retomado.rows[0]) return { ...retomado.rows[0], nuevo: false };

      const res = await cliente.query<{ id: string; horario_id: string }>(
        `INSERT INTO transporte_viaje
           (horario_id, chofer_id, fecha, estado, lat_actual, lng_actual, iniciado_en, odometro_inicio)
         VALUES ($1, $2, ${SQL_HOY_RD}, 'en_curso', $3, $4, now(), $5)
         RETURNING id, horario_id`,
        [datos.horarioId, usuario.id, datos.lat ?? null, datos.lng ?? null, datos.odometro ?? null],
      );

      return { ...res.rows[0], nuevo: true };
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.viaje_iniciado",
      entidad: "transporte_viaje",
      entidadId: viaje.id,
      datos: { horarioId: datos.horarioId },
    });

    // Avisar «ya arrancó» no debe tumbar el inicio del viaje si falla.
    if (viaje.nuevo) {
      void avisarArranque(viaje.id).catch((error) =>
        console.error("[transporte] no se pudo avisar el arranque:", error),
      );
    }

    refrescarTransporte();
    // El horario real del viaje: si ya había uno abierto se retoma ese, que
    // puede no ser el turno elegido en pantalla.
    return { ok: true, viajeId: viaje.id, horarioId: viaje.horario_id };
  } catch (error) {
    console.error("[transporte] Error al iniciar viaje:", error);
    return { ok: false, mensaje: "error_servidor" };
  }
}

/**
 * Posición GPS que transmite el dispositivo del chofer. Solo actualiza viajes
 * propios: el `chofer_id` en el WHERE impide mover la guagua de otro.
 */
export async function actualizarPosicionViaje(datos: {
  viajeId: string;
  lat: number;
  lng: number;
  rumbo?: number;
  velocidadKmh?: number;
  /** Precisión del GPS en metros (`coords.accuracy`). */
  precisionM?: number;
  paradaActualId?: string | null;
}): Promise<{ ok: boolean }> {
  const usuario = await requerirPermiso("transporte.operar");

  if (
    !UUID.test(datos.viajeId) ||
    !Number.isFinite(datos.lat) ||
    !Number.isFinite(datos.lng) ||
    Math.abs(datos.lat) > 90 ||
    Math.abs(datos.lng) > 180
  ) {
    return { ok: false };
  }

  try {
    const fila = await consultarUna<{ id: string }>(
      `UPDATE transporte_viaje
          SET lat_actual = $2,
              lng_actual = $3,
              rumbo = COALESCE($4, rumbo),
              velocidad_kmh = COALESCE($5, velocidad_kmh),
              parada_actual_id = COALESCE($6, parada_actual_id),
              actualizado_en = now()
        WHERE id = $1 AND chofer_id = $7
        RETURNING id`,
      [
        datos.viajeId,
        datos.lat,
        datos.lng,
        datos.rumbo ?? 0,
        datos.velocidadKmh ?? 0,
        datos.paradaActualId ?? null,
        usuario.id,
      ],
    );

    if (fila) {
      // El tope de 5 s se aplica aquí y no en el cliente: así un dispositivo
      // modificado no puede inflar el historial.
      await consultarUna(
        `INSERT INTO transporte_posicion
           (viaje_id, lat, lng, precision_m, rumbo, velocidad_kmh)
         SELECT $1, $2, $3, $4, $5, $6
          WHERE NOT EXISTS (
            SELECT 1 FROM transporte_posicion
             WHERE viaje_id = $1
               AND registrado_en > now() - interval '5 seconds')
         RETURNING id`,
        [
          datos.viajeId,
          datos.lat,
          datos.lng,
          Number.isFinite(datos.precisionM) ? datos.precisionM : null,
          datos.rumbo ?? null,
          datos.velocidadKmh ?? null,
        ],
      );
    }

    if (fila) {
      // Si está en una parada, se marca como actual y se avisa a quien espera.
      // Un fallo aquí no puede perder la posición, que ya quedó guardada.
      try {
        const paradaId = await avisarProgreso(datos.viajeId, datos.lat, datos.lng);

        if (paradaId) {
          await consultarUna(
            `UPDATE transporte_viaje SET parada_actual_id = $2 WHERE id = $1 RETURNING id`,
            [datos.viajeId, paradaId],
          );
        }
      } catch (error) {
        console.error("[transporte] no se pudieron enviar los avisos de progreso:", error);
      }
    }

    return { ok: Boolean(fila) };
  } catch (error) {
    console.error("[transporte] Error al actualizar posición GPS:", error);
    return { ok: false };
  }
}

/**
 * El chofer termina su viaje. Solo se audita si el viaje era suyo y seguía
 * abierto; antes quedaba registro aunque el UPDATE no tocara ninguna fila.
 */
export async function finalizarViaje(datos: {
  viajeId: string;
  /** Odómetro al llegar (opcional): no puede ser menor que el de salida. */
  odometro?: number | null;
}): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirPermiso("transporte.operar");

  if (!UUID.test(datos.viajeId)) {
    return { ok: false, mensaje: "datos_invalidos" };
  }
  if (!(await odometroValido(datos.odometro))) return { ok: false, mensaje: "odometro_invalido" };

  try {
    const fila = await consultarUna<{ id: string }>(
      `UPDATE transporte_viaje
          SET estado = 'completado',
              finalizado_en = now(),
              actualizado_en = now(),
              odometro_fin = COALESCE($3::int, odometro_fin)
        WHERE id = $1 AND chofer_id = $2
          AND estado IN ('en_curso', 'averiado')
          AND ($3::int IS NULL OR odometro_inicio IS NULL OR $3::int >= odometro_inicio)
        RETURNING id`,
      [datos.viajeId, usuario.id, datos.odometro ?? null],
    );

    if (!fila) return { ok: false, mensaje: "viaje_no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.viaje_finalizado",
      entidad: "transporte_viaje",
      entidadId: datos.viajeId,
    });

    refrescarTransporte();
    return { ok: true };
  } catch (error) {
    console.error("[transporte] Error al finalizar viaje:", error);
    return { ok: false, mensaje: "error_servidor" };
  }
}

/**
 * Avería o problema en ruta. Avisa de inmediato a los estudiantes convocados
 * hoy a ese turno. El viaje tiene que ser del chofer que reporta.
 */
export async function reportarIncidencia(datos: {
  viajeId: string;
  tipo: TipoIncidenciaTransporte;
  descripcion: string;
  lat?: number;
  lng?: number;
}): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirPermiso("transporte.operar");
  const descripcion = datos.descripcion.trim();

  if (
    !UUID.test(datos.viajeId) ||
    !TIPOS_INCIDENCIA.includes(datos.tipo) ||
    descripcion.length === 0 ||
    descripcion.length > 500
  ) {
    return { ok: false, mensaje: "datos_invalidos" };
  }

  try {
    const registrada = await enTransaccion(async (cliente) => {
      const viaje = await cliente.query<{ horario_id: string }>(
        `SELECT horario_id FROM transporte_viaje WHERE id = $1 AND chofer_id = $2`,
        [datos.viajeId, usuario.id],
      );
      const horarioId = viaje.rows[0]?.horario_id;
      if (!horarioId) return false;

      await cliente.query(
        `INSERT INTO transporte_incidencia
           (viaje_id, chofer_id, tipo, descripcion, lat, lng)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          datos.viajeId,
          usuario.id,
          datos.tipo,
          descripcion,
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
        [titulo, descripcion, horarioId],
      );

      return true;
    });

    if (!registrada) return { ok: false, mensaje: "viaje_no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.incidencia_reportada",
      entidad: "transporte_incidencia",
      datos: { viajeId: datos.viajeId, tipo: datos.tipo },
    });

    programarDespachoCorreo();
    refrescarTransporte();
    return { ok: true };
  } catch (error) {
    console.error("[transporte] Error al reportar incidencia:", error);
    return { ok: false, mensaje: "error_servidor" };
  }
}

/**
 * Marca a mano la parada actual. Respaldo para zonas rurales donde el GPS o
 * la cobertura se cortan.
 */
export async function actualizarParadaViaje(datos: {
  viajeId: string;
  paradaId: string;
}): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirPermiso("transporte.operar");

  if (!UUID.test(datos.viajeId) || !UUID.test(datos.paradaId)) {
    return { ok: false, mensaje: "datos_invalidos" };
  }

  try {
    const fila = await consultarUna<{ id: string }>(
      `UPDATE transporte_viaje v
          SET parada_actual_id = p.id,
              lat_actual = COALESCE(v.lat_actual, p.lat),
              lng_actual = COALESCE(v.lng_actual, p.lng),
              actualizado_en = now()
         FROM transporte_parada p
        WHERE v.id = $1
          AND v.chofer_id = $2
          AND p.id = $3
        RETURNING v.id`,
      [datos.viajeId, usuario.id, datos.paradaId],
    );

    if (!fila) return { ok: false, mensaje: "viaje_no_encontrado" };

    refrescarTransporte();
    return { ok: true };
  } catch (error) {
    console.error("[transporte] Error al actualizar parada actual:", error);
    return { ok: false, mensaje: "error_servidor" };
  }
}

/**
 * Pasajeros de un turno para el chofer cuando cambia de horario en pantalla.
 */
export async function cargarPasajerosHorario(
  horarioId: string,
): Promise<{ ok: boolean; pasajeros: PasajeroViaje[] }> {
  await requerirPermiso("transporte.operar");

  if (!UUID.test(horarioId)) return { ok: false, pasajeros: [] };

  try {
    const pasajeros = await obtenerPasajerosHorario(horarioId);
    return { ok: true, pasajeros };
  } catch (error) {
    console.error("[transporte] Error al obtener pasajeros:", error);
    return { ok: false, pasajeros: [] };
  }
}

/** El chofer marca quién subió (o lo deshace). Vale para todos: recurrentes y puntuales. */
export async function marcarAbordaje(horarioId: string, clave: string, subio: boolean): Promise<{ ok: boolean }> {
  const usuario = await requerirPermiso("transporte.operar");

  if (!UUID.test(horarioId) || !UUID.test(clave) || typeof subio !== "boolean") return { ok: false };

  try {
    const nombre = await marcarAbordajeEnBase(horarioId, clave, subio, usuario.id);

    if (!nombre) return { ok: false };
    await registrar({ usuarioId: usuario.id, accion: subio ? "transporte.abordo" : "transporte.abordo_deshecho", entidad: "transporte_horario", entidadId: horarioId, datos: { clave, nombre } });

    return { ok: true };
  } catch (error) {
    console.error("[transporte] no se pudo marcar el abordaje", error);

    return { ok: false };
  }
}

/**
 * Habilita o pausa un turno oficial del transporte institucional
 * (`/operaciones/transporte`, requiere permiso `transporte.gestionar`).
 */
export async function alternarHorarioTransporte(
  horarioId: string,
  activo: boolean,
): Promise<{ ok: boolean; mensaje?: string }> {
  const usuario = await requerirPermiso("transporte.gestionar");

  if (!UUID.test(horarioId)) {
    return { ok: false, mensaje: "datos_invalidos" };
  }

  try {
    const actualizado = await consultarUna<{ id: string; codigo: string }>(
      `UPDATE transporte_horario
          SET activo = $2
        WHERE id = $1
      RETURNING id, codigo`,
      [horarioId, Boolean(activo)],
    );

    if (!actualizado) return { ok: false, mensaje: "no_encontrado" };

    await registrar({
      usuarioId: usuario.id,
      accion: "transporte.horario_actualizado",
      entidad: "transporte_horario",
      entidadId: actualizado.id,
      datos: { codigo: actualizado.codigo, activo: Boolean(activo) },
    });

    refrescarTransporte();
    return { ok: true };
  } catch (error) {
    console.error("[transporte] Error actualizando horario:", error);
    return { ok: false, mensaje: "error_interno" };
  }
}

/** El odómetro es opcional; si viene, entero, que no retroceda ni salte más de lo creíble. */
async function odometroValido(km: number | null | undefined): Promise<boolean> {
  if (km === null || km === undefined) return true;
  if (!Number.isInteger(km) || km < 0 || km > 9_999_999) return false;
  const ultimo = await ultimoOdometro();

  return ultimo === null || (km >= ultimo && km - ultimo <= SALTO_MAXIMO_KM);
}
