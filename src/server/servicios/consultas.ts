import "server-only";

import { hayClaveAnthropic } from "@/lib/anthropic-cliente";
import { limpiarEnv } from "@/lib/correos-plantillas";
import { consultarUna } from "@/lib/db";
import { hayClaveGemini } from "@/lib/gemini-cliente";
import { clienteGroq } from "@/lib/groq-cliente";
import { cadenaIA, type Proveedor } from "@/lib/modelo-ia";
import { clienteOpenAI } from "@/lib/openai-cliente";
import type { ClaveServicio, EstadoServicio } from "@/lib/servicios-externos";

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
export async function estadosDeServicios(): Promise<Record<ClaveServicio, EstadoServicio>> {
  const puesta = (...claves: (string | undefined)[]): EstadoServicio =>
    claves.every((c) => limpiarEnv(c)) ? "clave_puesta" : "falta_clave";
  const enUso = cadenaIA();
  const ia = (proveedor: Proveedor, hayClave: boolean): EstadoServicio =>
    !hayClave ? "falta_clave" : enUso.includes(proveedor) ? "clave_puesta" : "fuera_de_uso";

  const resend = puesta(process.env.RESEND_API_KEY);
  const fallando = resend === "clave_puesta" && (await correoFallando());

  return {
    // Si esta pantalla se pinta, la base y la sesión ya respondieron.
    supabase: "conectado",
    vercel: process.env.VERCEL ? "conectado" : "en_su_panel",
    ionos: "en_su_panel",
    elevenlabs: puesta(process.env.ELEVENLABS_API_KEY),
    claude: ia("anthropic", hayClaveAnthropic()),
    openai: ia("openai", clienteOpenAI.hayClave()),
    resend: fallando ? "con_fallos" : resend,
    gemini: ia("gemini", hayClaveGemini()),
    groq: ia("groq", clienteGroq.hayClave()),
    turn: puesta(process.env.TURN_URL, process.env.TURN_USUARIO, process.env.TURN_CLAVE),
    tasareal: puesta(process.env.TASAREAL_API_KEY),
    google: "en_su_panel",
    push: puesta(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY),
    github: "en_su_panel",
    esri: "sin_clave",
    jitsi: "sin_clave",
    rnc: "sin_clave",
  };
}
