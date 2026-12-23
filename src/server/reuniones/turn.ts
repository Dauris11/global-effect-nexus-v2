import { clavesSfu } from "./sfu-claves";

/**
 * Servidores para atravesar la red en las videollamadas. STUN (gratis, de Google) basta en casa y en la mayoría de
 * oficinas; detrás del NAT de los datos móviles hace falta un TURN. Dos formas de tenerlo:
 *
 *   · Cloudflare: `TURN_KEY_ID` y `TURN_KEY_API_TOKEN`. No da un usuario fijo: se le pide uno temporal en cada entrada
 *     a la sala, así que la clave de la cuenta nunca llega al navegador.
 *   · Cualquier otro con usuario fijo: `TURN_URL`, `TURN_USUARIO` y `TURN_CLAVE`.
 *
 * Si Cloudflare no contesta, la sala abre igual con STUN: es peor quedarse sin reunión que sin datos móviles.
 */
const STUN: RTCIceServer = { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] };
/** Más que la reunión más larga; Cloudflare admite hasta 48 horas. */
const VIGENCIA_SEGUNDOS = 12 * 60 * 60;

/** Las `TURN_KEY_*` solo son de TURN si el servidor de video tiene las suyas (ver `sfu-claves.ts`). */
const turnDeCloudflare = () => Boolean(process.env.TURN_KEY_ID && process.env.TURN_KEY_API_TOKEN) && !clavesSfu().prestadas;

export const turnConfigurado = () =>
  Boolean(turnDeCloudflare() || (process.env.TURN_URL && process.env.TURN_USUARIO && process.env.TURN_CLAVE));

async function deCloudflare(id: string, clave: string): Promise<RTCIceServer[] | null> {
  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: VIGENCIA_SEGUNDOS }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { iceServers } = (await res.json()) as { iceServers?: RTCIceServer[] };

    return Array.isArray(iceServers) && iceServers.length > 0 ? iceServers : null;
  } catch (error) {
    console.error("TURN de Cloudflare sin respuesta:", error instanceof Error ? error.message : error);

    return null;
  }
}

export async function servidoresIce(): Promise<RTCIceServer[]> {
  const { TURN_KEY_ID, TURN_KEY_API_TOKEN, TURN_URL, TURN_USUARIO, TURN_CLAVE } = process.env;

  if (turnDeCloudflare() && TURN_KEY_ID && TURN_KEY_API_TOKEN) {
    const servidores = await deCloudflare(TURN_KEY_ID.trim(), TURN_KEY_API_TOKEN.trim());

    if (servidores) return servidores;
  }

  if (!TURN_URL) return [STUN];

  return [STUN, { urls: TURN_URL.split(",").map((u) => u.trim()).filter(Boolean), username: TURN_USUARIO, credential: TURN_CLAVE }];
}
