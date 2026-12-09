import { consultar, consultarUna } from "@/lib/db";
import { ESTABILIDAD_VOZ_ELLY } from "@/lib/voz";
import { parametros } from "@/server/parametros/consultas";

/**
 * Voz propia de Elly AI: ElevenLabs, con la voz de Elly clonada de las muestras de
 * `docs/referencia/voz-elly/muestras-clon/` (cómo se hizo: `docs/referencia/voz-elly/README.md`).
 *
 * Sin `ELEVENLABS_API_KEY` o `ELEVENLABS_VOZ_ID` no hay voz propia y el navegador pone
 * la suya: el portal no depende de ElevenLabs para funcionar.
 */

type ConfigVoz = { clave: string; vozId: string; modelo: string };

export function configVozElly(): ConfigVoz | null {
  const clave = process.env.ELEVENLABS_API_KEY?.trim();
  const vozId = process.env.ELEVENLABS_VOZ_ID?.trim();

  if (!clave || !vozId) return null;

  // Flash v2.5: la mitad de créditos que Multilingual v2, con latencia baja y `language_code`.
  return { clave, vozId, modelo: process.env.ELEVENLABS_MODELO?.trim() || "eleven_flash_v2_5" };
}

/**
 * Un trozo de texto convertido en audio MP3, o `null` si ElevenLabs falla o tarda.
 * El texto nunca se registra aquí: son respuestas de Elly con datos de personas.
 */
export async function sintetizarVozElly(
  config: ConfigVoz,
  texto: string,
  idioma: "es" | "en",
): Promise<Response | null> {
  try {
    const respuesta = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.vozId)}?output_format=mp3_44100_64`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": config.clave, Accept: "audio/mpeg" },
        body: JSON.stringify({
          text: texto,
          model_id: config.modelo,
          language_code: idioma,
          voice_settings: {
            stability: ESTABILIDAD_VOZ_ELLY,
            similarity_boost: 0.8,
            style: 0,
            use_speaker_boost: true,
          },
        }),
        // Un trozo son una o dos frases: si pasa de 20 s, mejor la voz del navegador que el silencio.
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      },
    );

    if (!respuesta.ok || !respuesta.body) {
      console.error(`[voz-elly] ElevenLabs respondió ${respuesta.status}`);

      return null;
    }

    return respuesta;
  } catch (error) {
    console.error("[voz-elly] sin respuesta de ElevenLabs", error instanceof Error ? error.name : "");

    return null;
  }
}

const INICIO_MES_RD =
  "(date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo') AT TIME ZONE 'America/Santo_Domingo')";

export type ResumenVozMes = {
  lecturas: number;
  caracteres: number;
  personas: number;
  costoUsd: number;
  presupuestoUsd: number;
  /** 0–100; con presupuesto 0 la voz propia está apagada y vale 100. */
  porcentaje: number;
  agotado: boolean;
};

/** Medidor de la voz del mes (hora RD), aparte del de tokens de `ai_uso`. */
export async function resumenVozDelMes(): Promise<ResumenVozMes> {
  const [fila, valores] = await Promise.all([
    consultarUna<{ lecturas: string; caracteres: string; personas: string; costo: string }>(
      `SELECT count(*) FILTER (WHERE ok) AS lecturas,
              COALESCE(SUM(caracteres) FILTER (WHERE ok), 0) AS caracteres,
              count(DISTINCT usuario_id) AS personas,
              COALESCE(SUM(costo_usd), 0) AS costo
         FROM public.ai_uso_voz
        WHERE created_at >= ${INICIO_MES_RD}`,
    ).catch(() => null),
    parametros(),
  ]);

  const presupuestoUsd = Number(valores["voz.presupuesto_mensual_usd"]);
  const costoUsd = Number(fila?.costo ?? 0);

  return {
    lecturas: Number(fila?.lecturas ?? 0),
    caracteres: Number(fila?.caracteres ?? 0),
    personas: Number(fila?.personas ?? 0),
    costoUsd,
    presupuestoUsd,
    porcentaje: presupuestoUsd > 0 ? Math.min(100, Math.round((costoUsd / presupuestoUsd) * 100)) : 100,
    agotado: costoUsd >= presupuestoUsd,
  };
}

/**
 * Anota una lectura con su costo estimado: ElevenLabs cobra por carácter cuando
 * devuelve audio. Una lectura fallida se anota sin costo, para ver los fallos.
 */
export async function registrarUsoVoz(
  usuario: { id: string; rol: string },
  datos: { caracteres: number; latenciaMs: number; ok: boolean },
) {
  const valores = await parametros();
  const costo = datos.ok ? datos.caracteres * Number(valores["voz.precio_caracter_usd"]) : 0;

  await consultar(
    `INSERT INTO public.ai_uso_voz (usuario_id, rol, caracteres, latencia_ms, ok, costo_usd)
     VALUES ($1, $2, $3, $4, $5, round($6::numeric, 6))`,
    [usuario.id, usuario.rol, datos.caracteres, datos.latenciaMs, datos.ok, costo],
  );
}
