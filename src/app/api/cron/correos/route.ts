import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { turnoDeElly } from "@/server/ia/turno-diario";
import { vaciarAtrasados, vaciarColaCorreo } from "@/server/correos/cola";
import { despacharPush } from "@/server/push/despacho";
import { cerrarSalasOlvidadas, purgarGrabacionesViejas, purgarTranscripcionesViejas } from "@/server/reuniones/caducidad";
import { soltarInvitados } from "@/server/reuniones/invitados";
import { encolarReportesDeHoy } from "@/server/reportes/envios";
import { purgarSubidasViejas } from "@/server/subidas/leer";

/**
 * Vacía la cola de correos salientes: una vez al día completa y, con `?rapido=1`, cada minuto
 * desde Cloudflare (`cloudflare/automatizaciones`): reintenta lo que falló al enviarse.
 * Se protege con `CRON_SECRET` (`Authorization: Bearer …`).
 */

export const dynamic = "force-dynamic";

const huella = (v: string) => createHash("sha256").update(v).digest();

export async function GET(peticion: Request) {
  const secreto = process.env.CRON_SECRET;

  if (!secreto) return NextResponse.json({ error: "no_configurado" }, { status: 503 });

  const enviado = (peticion.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");

  if (!timingSafeEqual(huella(enviado), huella(secreto))) {
    return NextResponse.json({ error: "no_autorizado" }, { status: 401 });
  }

  const rapido = new URL(peticion.url).searchParams.has("rapido");

  // Los reportes programados salen con el de la mañana: el de cada minuto los mandaría a medianoche.
  if (!rapido) await encolarReportesDeHoy().catch((error) => console.error("[cron] reportes", error));

  const correos = rapido ? await vaciarAtrasados() : await vaciarColaCorreo(50);

  // El turno de Elly va después de los correos (no puede frenarlos) y antes del push, para que su aviso salga ya.
  if (!rapido) await turnoDeElly().catch((error) => console.error("[cron] elly", error));

  // Respaldo del push de lo urgente (normalmente lo dispara la actividad del portal; los recordatorios dependen de esto si nadie lo tiene abierto).
  await despacharPush().catch((error) => console.error("[cron] push", error));

  // El de cada minuto solo manda correos y avisos; la limpieza se queda para el diario.
  if (rapido) return NextResponse.json(correos);

  // Lo que quedó en el bucket temporal de la subida directa (formularios abandonados). Va en este cron y no en
  // uno propio para no sumar otro trabajo programado al plan del hosting.
  await purgarSubidasViejas().catch((error) => console.error("[cron] subidas", error));

  // Clases y reuniones en línea que quedaron abiertas, y grabaciones y transcripciones con más de un mes.
  await cerrarSalasOlvidadas().catch((error) => console.error("[cron] salas", error));
  await soltarInvitados().catch((error) => console.error("[cron] invitados", error));
  await purgarGrabacionesViejas().catch((error) => console.error("[cron] grabaciones", error));
  await purgarTranscripcionesViejas().catch((error) => console.error("[cron] transcripciones", error));

  return NextResponse.json(correos);
}
