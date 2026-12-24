import "server-only";

import { hayClaveAnthropic } from "@/lib/anthropic-cliente";
import { limpiarEnv } from "@/lib/correos-plantillas";
import { consultarUna } from "@/lib/db";
import { cadenaIA } from "@/lib/modelo-ia";
import type { ClaveServicio, EstadoServicio, ParteCloudflare } from "@/lib/servicios-externos";
import { puertaDeModelos } from "@/server/ia/cloudflare";
import { sfuConfigurado } from "@/server/reuniones/sfu";
import { turnConfigurado } from "@/server/reuniones/turn";

/** Hay fallos cuando lo último que pasó en la cola fue un error y no un envío. */
async function correoFallando(): Promise<boolean> {
  const fila = await consultarUna<{ fallando: boolean }>(
    `SELECT COALESCE(
              max(created_at) FILTER (WHERE estado = 'fallido')
                > COALESCE(max(enviado_en), '-infinity'::timestamptz),
              false) AS fallando
       FROM correo_cola`,
  );

  return fila?.fallando ?? false;
}

/**
 * Estado de cada servicio en ESTE servidor (el portal publicado y una máquina local tienen claves distintas).
 * Solo mira si la clave existe: nunca devuelve su valor, ni llama al proveedor, que tardaría y podría gastar saldo.
 */
export async function estadosDeServicios(): Promise<{ servicios: Record<ClaveServicio, EstadoServicio>; partes: Record<ParteCloudflare, EstadoServicio> }> {
  const puesta = (...claves: (string | undefined)[]): EstadoServicio =>
    claves.every((c) => limpiarEnv(c)) ? "clave_puesta" : "falta_clave";

  const resend = puesta(process.env.RESEND_API_KEY);
  const fallando = resend === "clave_puesta" && (await correoFallando());

  const partes: Record<ParteCloudflare, EstadoServicio> = {
    // Con clave pero sin `anthropic` en `IA_PROVEEDOR`, Elly está respondiendo con un proveedor de desarrollo.
    claude: !hayClaveAnthropic() ? "falta_clave" : cadenaIA().includes("anthropic") ? "clave_puesta" : "fuera_de_uso",
    voz: puesta(puertaDeModelos() ? "sí" : undefined),
    video: puesta(sfuConfigurado() ? "sí" : undefined),
    turn: puesta(turnConfigurado() ? "sí" : undefined),
    turnstile: puesta(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, process.env.TURNSTILE_SECRET_KEY),
  };

  const servicios: Record<ClaveServicio, EstadoServicio> = {
    // Si esta pantalla se pinta, la base y la sesión ya respondieron.
    supabase: "conectado",
    vercel: process.env.VERCEL ? "conectado" : "en_su_panel",
    ionos: "en_su_panel",
    // Lo opcional no cuenta para el estado del conjunto.
    cloudflare: [partes.claude, partes.voz, partes.video].includes("falta_clave") ? "falta_clave" : "clave_puesta",
    resend: fallando ? "con_fallos" : resend,
    tasareal: puesta(process.env.TASAREAL_API_KEY),
    google: "en_su_panel",
    push: puesta(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY),
    github: "en_su_panel",
    esri: "sin_clave",
    rnc: "sin_clave",
  };

  return { servicios, partes };
}
