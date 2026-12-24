import { limpiarEnv } from "@/lib/correos-plantillas";

/**
 * Modelos de voz de Cloudflare (Workers AI) con la MISMA puerta y el mismo pase de Claude (`CLOUDFLARE_AI_GATEWAY_URL` y
 * `CLOUDFLARE_AI_GATEWAY_TOKEN`), para no pedir otra clave. La cuenta y la puerta salen de la dirección.
 */
type Puerta = { cuenta: string; puerta: string; pase: string };

export function puertaDeModelos(): Puerta | null {
  const partes = limpiarEnv(process.env.CLOUDFLARE_AI_GATEWAY_URL).match(/^https:\/\/gateway\.ai\.cloudflare\.com\/v1\/([a-f0-9]{32})\/([\w-]+)/i);
  const pase = limpiarEnv(process.env.CLOUDFLARE_AI_GATEWAY_TOKEN);

  return partes && pase ? { cuenta: partes[1], puerta: partes[2], pase } : null;
}

/** Corre un modelo `@cf/…`. Devuelve `null` si falla. Nunca se registra lo enviado: lleva datos de personas. */
export async function correrModeloCloudflare(p: Puerta, modelo: string, entrada: Record<string, unknown>, esperaMs: number): Promise<Response | null> {
  try {
    // El modelo va en la dirección: con él en el cuerpo, la voz responde 200 con un JSON vacío y sin audio (24 dic 2026).
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${p.cuenta}/ai/run/${modelo}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${p.pase}`,
        "Content-Type": "application/json",
        "cf-aig-gateway-id": p.puerta,
        // Igual que con Claude: allá queda el uso, no el contenido.
        "cf-aig-collect-log-payload": "false",
      },
      body: JSON.stringify(entrada),
      signal: AbortSignal.timeout(esperaMs),
      cache: "no-store",
    });

    if (r.ok) return r;
    console.error(`[cloudflare] ${modelo} respondió ${r.status}`);
  } catch (error) {
    console.error(`[cloudflare] ${modelo} sin respuesta`, error instanceof Error ? error.name : "");
  }

  return null;
}
