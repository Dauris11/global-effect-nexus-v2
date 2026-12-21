"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { usuarioTienePermiso } from "@/lib/rbac";
import type { EstadoEspera } from "@/lib/transporte-espera";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { avisarQueLoSacaron, estadoEspera, listaDelViaje, revisarLlamado, type Actor } from "./espera";

/**
 * Acciones de la espera del viaje de la noche. Cada una vuelve a calcular la lista en el servidor y decide
 * con ella quién puede qué (`permisos` en `espera.ts`): lo que dice el navegador no cuenta. Quien no está en
 * el viaje ni maneja la guagua no puede tocar a nadie.
 */

export type ResultadoEspera = { ok: true; estado: EstadoEspera } | { ok: false; error: "no_permitido" | "invalida" | "salio_ya" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function actorDeSesion(): Promise<Actor> {
  const usuario = await requerirUsuario();
  const estudiante = usuario.rol === "estudiante" ? await estudianteDeUsuario(usuario.id) : null;

  return {
    usuarioId: usuario.id,
    estudianteId: estudiante?.id ?? null,
    esChofer: usuarioTienePermiso(usuario, "transporte.operar"),
  };
}

/** Lectura para refrescar la tarjeta cada pocos segundos (la usa la pantalla mientras espera). */
export async function leerEspera(horarioId: string): Promise<EstadoEspera | null> {
  if (!UUID.test(horarioId)) return null;
  const actor = await actorDeSesion();
  const estado = await estadoEspera(horarioId, actor);

  return estado && (estado.enViaje || actor.esChofer) ? estado : null;
}

type Cambio = "listo" | "no_listo" | "salio" | "volvio" | "abordo";

export async function cambiarEnEspera(horarioId: string, clave: string, cambio: Cambio): Promise<ResultadoEspera> {
  if (!UUID.test(horarioId) || !UUID.test(clave)) return { ok: false, error: "invalida" };

  const actor = await actorDeSesion();

  try {
    const estado = await estadoEspera(horarioId, actor);
    const pasajero = estado?.pasajeros.find((p) => p.clave === clave);

    if (!estado || !pasajero) return { ok: false, error: "invalida" };
    if (cambio === "abordo" ? !actor.esChofer : estado.viaje !== "pendiente") {
      return { ok: false, error: cambio === "abordo" ? "no_permitido" : "salio_ya" };
    }

    const puede =
      cambio === "listo" || cambio === "no_listo"
        ? pasajero.puedeListo
        : cambio === "salio"
          ? pasajero.puedeSalio
          : cambio === "volvio"
            ? pasajero.puedeVolver
            : actor.esChofer;

    if (!puede) return { ok: false, error: "no_permitido" };

    // Una fila por pasajero, viaje y día; cada cambio toca solo su par de columnas. Una consulta fija por
    // cambio (nada de armar el SET con texto).
    const SQL_DE: Record<Cambio, string> = {
      listo: `UPDATE transporte_pasajero_dia SET listo_en = now(), listo_por = $3
               WHERE fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date AND horario_id = $1 AND clave = $2`,
      no_listo: `UPDATE transporte_pasajero_dia SET listo_en = NULL, listo_por = NULL
                  WHERE fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date AND horario_id = $1 AND clave = $2`,
      salio: `UPDATE transporte_pasajero_dia SET salio_en = now(), salio_por = $3
               WHERE fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date AND horario_id = $1 AND clave = $2`,
      volvio: `UPDATE transporte_pasajero_dia SET salio_en = NULL, salio_por = NULL
                WHERE fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date AND horario_id = $1 AND clave = $2`,
      abordo: `UPDATE transporte_pasajero_dia SET abordo_en = now(), abordo_por = $3
                WHERE fecha = (now() AT TIME ZONE 'America/Santo_Domingo')::date AND horario_id = $1 AND clave = $2`,
    };
    const usaActor = cambio === "listo" || cambio === "salio" || cambio === "abordo";
    await consultar(
      `INSERT INTO transporte_pasajero_dia (fecha, horario_id, clave)
       VALUES (${SQL_HOY_RD}, $1, $2)
       ON CONFLICT (fecha, horario_id, clave) DO NOTHING`,
      [horarioId, clave],
    );
    await consultar(SQL_DE[cambio], usaActor ? [horarioId, clave, actor.usuarioId] : [horarioId, clave]);

    await registrar({
      usuarioId: actor.usuarioId,
      accion: `transporte.espera_${cambio}`,
      entidad: "transporte_horario",
      entidadId: horarioId,
      datos: { clave, nombre: pasajero.nombre },
    });

    if (cambio === "salio" && !pasajero.esYo) {
      const fila = (await listaDelViaje(horarioId)).find((f) => f.clave === clave);
      const quien = await consultar<{ nombre: string }>(`SELECT nombre FROM usuario WHERE id = $1`, [actor.usuarioId]);
      if (fila?.usuario_id) await avisarQueLoSacaron(fila.usuario_id, quien[0]?.nombre ?? "", estado.nombre);
    }
    if (cambio !== "abordo") await revisarLlamado(horarioId);

    revalidatePath("/[locale]/portal/estudiante/transporte", "page");
    revalidatePath("/[locale]/portal/chofer", "page");

    const nuevo = await estadoEspera(horarioId, actor);

    return nuevo ? { ok: true, estado: nuevo } : { ok: false, error: "error" };
  } catch (error) {
    console.error("[transporte] no se pudo cambiar la espera", error);
    return { ok: false, error: "error" };
  }
}
