import { GUIA_VOZ_ELLY } from "@/lib/voz";

/**
 * Voz propia de Elly AI: un servidor de VoiceStudio con el motor VoxCPM2 y el perfil
 * de voz de Elly (cómo montarlo: `docs/referencia/voz-elly/`).
 *
 * Se habla con su API compatible con OpenAI (`POST /v1/audio/speech`), así que
 * cualquier servidor con ese contrato sirve. Sin `ELLY_VOZ_URL` o `ELLY_VOZ_PERFIL`
 * no hay voz propia y el navegador pone la suya: el portal no depende de este servidor.
 */

type ConfigVoz = { url: string; clave: string; perfil: string; modelo: string };

export function configVozElly(): ConfigVoz | null {
  const url = process.env.ELLY_VOZ_URL?.trim().replace(/\/+$/, "");
  const perfil = process.env.ELLY_VOZ_PERFIL?.trim();

  if (!url || !perfil) return null;

  return {
    url,
    perfil,
    clave: process.env.ELLY_VOZ_CLAVE?.trim() ?? "",
    modelo: process.env.ELLY_VOZ_MODELO?.trim() || "voxcpm2",
  };
}

/**
 * Un trozo de texto convertido en audio MP3, o `null` si el servidor falla o tarda.
 * El texto nunca se registra: son respuestas de Elly con datos de personas.
 */
export async function sintetizarVozElly(
  config: ConfigVoz,
  texto: string,
  idioma: "es" | "en",
): Promise<Response | null> {
  try {
    const respuesta = await fetch(`${config.url}/v1/audio/speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.clave ? { Authorization: `Bearer ${config.clave}` } : {}),
      },
      body: JSON.stringify({
        model: config.modelo,
        voice: config.perfil,
        input: texto,
        language: idioma,
        response_format: "mp3",
        guidance_scale: GUIA_VOZ_ELLY[idioma],
      }),
      // Un trozo son una o dos frases: si pasa de 30 s, mejor la voz del navegador que el silencio.
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });

    if (!respuesta.ok || !respuesta.body) {
      console.error(`[voz-elly] el servidor respondió ${respuesta.status}`);

      return null;
    }

    return respuesta;
  } catch (error) {
    console.error("[voz-elly] sin respuesta del servidor de voz", error instanceof Error ? error.name : "");

    return null;
  }
}
