import { getTranslations } from "next-intl/server";

import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import type { EstadoEspera, PasajeroEspera } from "@/lib/transporte-espera";
import { programarDespachoPush } from "@/server/push/despacho";

import { ORDEN_RECURRENTE, SQL_ORDEN_PUNTUAL, SQL_SIGUE_VIAJANDO } from "./reglas";

/**
 * Espera del viaje de la noche (migración 0209, decisión del usuario del 21 dic 2026).
 *
 * De noche la guagua no sale ni se llama al chofer hasta que cada pasajero marca «Terminé». Cualquiera del
 * viaje puede marcar que otro «ya se fue» (hay quien se va sin avisar) y quien invitó a alguien sin cuenta,
 * o cualquiera del viaje, lo marca por él. No hay salida forzada: el viaje solo se destraba marcando.
 *
 * La lista es la misma que ve el chofer: recurrentes del día de la semana más los puntuales de hoy, sin
 * repetir (la clave es el id del estudiante, o el de la inscripción si no hay estudiante).
 */

type FilaLista = {
  clave: string;
  nombre: string;
  usuario_id: string | null;
  inscrito_por: string | null;
  parada: string;
  parada_orden: number;
  listo: boolean;
  salio: boolean;
  abordo: boolean;
  salio_por: string | null;
  salio_por_nombre: string | null;
};

const SQL_DOW_RD = `EXTRACT(ISODOW FROM (now() AT TIME ZONE 'America/Santo_Domingo'))::smallint`;

/** Pasajeros de hoy de un viaje, con su estado de la noche. */
export async function listaDelViaje(horarioId: string): Promise<FilaLista[]> {
  return consultar<FilaLista>(
    `WITH lista AS (
       SELECT r.estudiante_id::text AS clave, e.nombre, e.usuario_id, NULL::uuid AS inscrito_por,
              pa.nombre AS parada, pa.orden AS parada_orden, ${ORDEN_RECURRENTE} AS orden_fila, r.id
         FROM transporte_inscripcion_recurrente r
         JOIN estudiante e ON e.id = r.estudiante_id
         JOIN transporte_parada pa ON pa.id = r.parada_abordaje_id
        WHERE r.horario_id = $1 AND r.activo AND r.dia_semana = ${SQL_DOW_RD} AND ${SQL_SIGUE_VIAJANDO}
       UNION ALL
       SELECT COALESCE(d.estudiante_id::text, d.id::text), COALESCE(e.nombre, d.nombre_beneficiario), e.usuario_id,
              d.inscrito_por, pa.nombre, pa.orden, ${SQL_ORDEN_PUNTUAL}, d.id
         FROM transporte_inscripcion_diaria d
         LEFT JOIN estudiante e ON e.id = d.estudiante_id
         JOIN transporte_parada pa ON pa.id = d.parada_abordaje_id
        WHERE d.horario_id = $1 AND d.fecha = ${SQL_HOY_RD}
     ), unica AS (
       -- La puntual de alguien con sesión primero: trae quién invitó, que la recurrente no tiene.
       SELECT DISTINCT ON (clave) * FROM lista ORDER BY clave, orden_fila, id
     )
     SELECT l.clave, l.nombre, l.usuario_id, l.inscrito_por, l.parada, l.parada_orden,
            s.listo_en IS NOT NULL AS listo, s.salio_en IS NOT NULL AS salio, s.abordo_en IS NOT NULL AS abordo,
            s.salio_por, us.nombre AS salio_por_nombre
       FROM unica l
       LEFT JOIN transporte_pasajero_dia s
              ON s.fecha = ${SQL_HOY_RD} AND s.horario_id = $1 AND s.clave = l.clave
       LEFT JOIN usuario us ON us.id = s.salio_por
      ORDER BY l.parada_orden, l.nombre`,
    [horarioId],
  );
}

/** Estado del viaje de hoy para ese horario: aún no sale, en curso o ya terminó. */
async function estadoDelViaje(horarioId: string): Promise<EstadoEspera["viaje"]> {
  const fila = await consultarUna<{ estado: string }>(
    `SELECT estado FROM transporte_viaje
      WHERE horario_id = $1 AND fecha = ${SQL_HOY_RD} AND estado IN ('en_curso', 'completado', 'averiado')
      ORDER BY (estado = 'en_curso') DESC, iniciado_en DESC NULLS LAST LIMIT 1`,
    [horarioId],
  );

  if (!fila) return "pendiente";

  return fila.estado === "completado" ? "terminado" : "en_curso";
}

export type Actor = { usuarioId: string; estudianteId: string | null; esChofer: boolean };

/**
 * Lo que una persona puede hacer con cada pasajero. Un estudiante con cuenta solo marca SU «Terminé»; a un
 * invitado sin cuenta lo marca quien lo invitó o cualquiera del viaje; «ya se fue» lo marca cualquiera del
 * viaje (o el chofer), y lo deshace el propio pasajero, quien lo marcó o el chofer.
 */
function permisos(fila: FilaLista, actor: Actor, enViaje: boolean) {
  const esYo = Boolean(actor.estudianteId) && fila.clave === actor.estudianteId;
  const sinCuenta = !fila.usuario_id;
  const loInvite = fila.inscrito_por === actor.usuarioId;

  return {
    esYo,
    loInvite,
    puedeListo: esYo || (sinCuenta && (enViaje || actor.esChofer)),
    puedeSalio: !fila.salio && (enViaje || actor.esChofer),
    puedeVolver: fila.salio && (esYo || fila.salio_por === actor.usuarioId || actor.esChofer || (sinCuenta && loInvite)),
  };
}

export async function estadoEspera(horarioId: string, actor: Actor): Promise<EstadoEspera | null> {
  const horario = await consultarUna<{ id: string; nombre: string; hora_salida: string; espera_a_todos: boolean }>(
    `SELECT id, nombre, hora_salida::text, espera_a_todos FROM transporte_horario WHERE id = $1 AND activo`,
    [horarioId],
  );

  if (!horario) return null;

  const [filas, viaje, llamado] = await Promise.all([
    listaDelViaje(horarioId),
    estadoDelViaje(horarioId),
    consultarUna<{ si: boolean }>(
      `SELECT true AS si FROM transporte_llamado WHERE fecha = ${SQL_HOY_RD} AND horario_id = $1`,
      [horarioId],
    ),
  ]);

  const enViaje = filas.some((f) => f.clave === actor.estudianteId || f.inscrito_por === actor.usuarioId);
  const pasajeros: PasajeroEspera[] = filas.map((f) => ({
    clave: f.clave,
    nombre: f.nombre,
    parada: f.parada,
    listo: f.listo,
    salio: f.salio,
    abordo: f.abordo,
    salioPor: f.salio_por_nombre,
    ...permisos(f, actor, enViaje),
  }));
  const quedan = pasajeros.filter((p) => !p.salio);
  const listos = quedan.filter((p) => p.listo).length;

  return {
    horarioId,
    nombre: horario.nombre,
    horaSalida: horario.hora_salida.slice(0, 5),
    esperaATodos: horario.espera_a_todos,
    viaje,
    total: quedan.length,
    listos,
    todosListos: quedan.length > 0 && listos === quedan.length,
    llamado: Boolean(llamado),
    enViaje,
    pasajeros,
  };
}

/** Los viajes de hoy que esperan a todos y donde esta persona tiene que ver (o el chofer, todos). */
export async function esperasDeHoy(actor: Actor): Promise<EstadoEspera[]> {
  const horarios = await consultar<{ id: string }>(
    `SELECT id FROM transporte_horario WHERE activo AND espera_a_todos ORDER BY orden`,
  );
  const estados = await Promise.all(horarios.map((h) => estadoEspera(h.id, actor)));

  return estados.filter((e): e is EstadoEspera => Boolean(e && (e.enViaje || actor.esChofer) && e.viaje !== "terminado"));
}

/** ¿Puede arrancar el chofer? Solo cuenta en los viajes que esperan a todos y con alguien en la lista. */
export async function puedeArrancar(horarioId: string): Promise<boolean> {
  const fila = await consultarUna<{ espera_a_todos: boolean }>(
    `SELECT espera_a_todos FROM transporte_horario WHERE id = $1`,
    [horarioId],
  );

  if (!fila?.espera_a_todos) return true;

  const quedan = (await listaDelViaje(horarioId)).filter((f) => !f.salio);

  return quedan.every((f) => f.listo);
}

/** Choferes activos (por permiso, sin contar a owner y admin, que no manejan la guagua). */
async function choferes(): Promise<{ id: string; idioma: string }[]> {
  return consultar<{ id: string; idioma: string }>(
    `SELECT u.id, u.idioma
       FROM usuario u
      WHERE u.activo
        AND COALESCE(
              (SELECT up.concedido FROM usuario_permiso up JOIN permiso p ON p.id = up.permiso_id
                WHERE up.usuario_id = u.id AND p.codigo = 'transporte.operar'),
              EXISTS (SELECT 1 FROM rol_permiso rp JOIN permiso p ON p.id = rp.permiso_id
                       WHERE rp.rol_id = u.rol_id AND p.codigo = 'transporte.operar')
            )
        AND u.rol_id IN (SELECT id FROM rol WHERE nombre = 'chofer')`,
  );
}

/** Avisos de transporte: tipo `transporte` para que salgan por push (`despacho.ts`). */
async function avisar(
  destinos: { id: string; idioma: string }[],
  que: "listos" | "espera" | "teSacaron",
  valores: Record<string, string | number>,
  enlace: string,
) {
  if (destinos.length === 0) return;

  const textos = {
    es: await getTranslations({ locale: "es", namespace: "transport.espera.aviso" }),
    en: await getTranslations({ locale: "en", namespace: "transport.espera.aviso" }),
  };

  for (const d of destinos) {
    const t = textos[d.idioma === "en" ? "en" : "es"];

    await consultar(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $3, 'transporte', $4)`,
      [d.id, t(`${que}.titulo`, valores), t(`${que}.mensaje`, valores), enlace],
    );
  }
  programarDespachoPush();
}

/**
 * Tras cualquier cambio en la lista: si todos quedaron listos se llama al chofer UNA vez; si alguien se sumó
 * o deshizo su «Terminé» después de llamarlo, se le avisa que espere y se vuelve a llamar al completarse.
 */
export async function revisarLlamado(horarioId: string): Promise<void> {
  const horario = await consultarUna<{ nombre: string; espera_a_todos: boolean }>(
    `SELECT nombre, espera_a_todos FROM transporte_horario WHERE id = $1`,
    [horarioId],
  );

  if (!horario?.espera_a_todos || (await estadoDelViaje(horarioId)) !== "pendiente") return;

  const quedan = (await listaDelViaje(horarioId)).filter((f) => !f.salio);
  const listos = quedan.length > 0 && quedan.every((f) => f.listo);

  if (listos) {
    const nuevo = await consultarUna<{ si: boolean }>(
      `INSERT INTO transporte_llamado (fecha, horario_id) VALUES (${SQL_HOY_RD}, $1)
       ON CONFLICT DO NOTHING RETURNING true AS si`,
      [horarioId],
    );
    if (nuevo) await avisar(await choferes(), "listos", { viaje: horario.nombre, n: quedan.length }, "/portal/chofer");
    return;
  }

  const borrado = await consultarUna<{ si: boolean }>(
    `DELETE FROM transporte_llamado WHERE fecha = ${SQL_HOY_RD} AND horario_id = $1 RETURNING true AS si`,
    [horarioId],
  );
  if (borrado) {
    await avisar(await choferes(), "espera", { viaje: horario.nombre, faltan: quedan.filter((f) => !f.listo).length }, "/portal/chofer");
  }
}

/** Al pasajero con cuenta que otro marcó como «ya se fue», para que pueda decir «sigo aquí». */
export async function avisarQueLoSacaron(usuarioId: string, quien: string, viaje: string): Promise<void> {
  const destino = await consultarUna<{ id: string; idioma: string }>(
    `SELECT id, idioma FROM usuario WHERE id = $1 AND activo`,
    [usuarioId],
  );

  if (destino) await avisar([destino], "teSacaron", { quien, viaje }, "/portal/estudiante/transporte");
}

export { estadoDelViaje };
