import { consultar, consultarUna } from "@/lib/db";
import { GUIA_VOZ_ELLY, VENTANA_ENCENDIDA_VOZ_S } from "@/lib/voz";
import { parametros } from "@/server/parametros/consultas";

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
      // Un trozo son una o dos frases; 50 s cubre casi todo un arranque en frío sin pasar el
      // `maxDuration` de la ruta. Si no llega, mejor la voz del navegador que el silencio.
      signal: AbortSignal.timeout(50_000),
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

const INICIO_MES_RD =
  "(date_trunc('month', now() AT TIME ZONE 'America/Santo_Domingo') AT TIME ZONE 'America/Santo_Domingo')";

export type ResumenVozMes = {
  lecturas: number;
  caracteres: number;
  personas: number;
  segundosCobrados: number;
  costoUsd: number;
  presupuestoUsd: number;
  /** 0–100; con presupuesto 0 la voz propia está apagada y vale 100. */
  porcentaje: number;
  agotado: boolean;
};

/** Medidor de la voz del mes (hora RD), aparte del de tokens de `ai_uso`. */
export async function resumenVozDelMes(): Promise<ResumenVozMes> {
  const [fila, valores] = await Promise.all([
    consultarUna<{ lecturas: string; caracteres: string; personas: string; segundos: string; costo: string }>(
      `SELECT count(*) FILTER (WHERE ok) AS lecturas,
              COALESCE(SUM(caracteres) FILTER (WHERE ok), 0) AS caracteres,
              count(DISTINCT usuario_id) AS personas,
              COALESCE(SUM(segundos_cobrados), 0) AS segundos,
              COALESCE(SUM(costo_usd), 0) AS costo
         FROM public.ai_uso_voz
        WHERE created_at >= ${INICIO_MES_RD}`,
    ).catch(() => null),
    parametros(),
  ]);

  const presupuestoUsd = Number(valores["voz.presupuesto_mensual_usd"]);
  const costoUsd = Number(fila?.costo ?? 0);
  const agotado = costoUsd >= presupuestoUsd;

  return {
    lecturas: Number(fila?.lecturas ?? 0),
    caracteres: Number(fila?.caracteres ?? 0),
    personas: Number(fila?.personas ?? 0),
    segundosCobrados: Number(fila?.segundos ?? 0),
    costoUsd,
    presupuestoUsd,
    porcentaje: presupuestoUsd > 0 ? Math.min(100, Math.round((costoUsd / presupuestoUsd) * 100)) : 100,
    agotado,
  };
}

/**
 * Anota una lectura y su costo estimado. Modal cobra el contenedor encendido, no la
 * petición: si la anterior terminó hace más que la ventana en que se queda esperando,
 * esta lo arrancó (su latencia ya incluye el arranque) y lo deja encendido otra
 * ventana; si no, solo alarga lo que ya estaba encendido desde que acabó la anterior.
 */
export async function registrarUsoVoz(
  usuario: { id: string; rol: string },
  datos: { caracteres: number; latenciaMs: number; ok: boolean },
) {
  const valores = await parametros();
  const precio = Number(valores["voz.precio_segundo_usd"]);

  await consultar(
    `WITH previa AS (SELECT max(created_at) AS fin FROM public.ai_uso_voz),
          cobro AS (
            SELECT CASE
                     WHEN previa.fin IS NULL
                       OR now() - make_interval(secs => $4::numeric / 1000) - previa.fin > make_interval(secs => $6::numeric)
                     THEN $4::numeric / 1000 + $6::numeric
                     ELSE GREATEST(0, EXTRACT(EPOCH FROM now() - previa.fin))
                   END AS segundos
              FROM previa)
     INSERT INTO public.ai_uso_voz (usuario_id, rol, caracteres, latencia_ms, ok, segundos_cobrados, costo_usd)
     SELECT $1, $2, $3, $4, $5, round(cobro.segundos, 2), round(cobro.segundos * $7::numeric, 6)
       FROM cobro`,
    [usuario.id, usuario.rol, datos.caracteres, datos.latenciaMs, datos.ok, VENTANA_ENCENDIDA_VOZ_S, precio],
  );
}

/**
 * Enciende el servidor de voz sin esperar: el arranque en frío tarda ~75 s y así, cuando
 * llegue la primera respuesta de Elly, ya está listo. Se corta a los 3 s a propósito: la
 * petición ya llegó a Modal y el contenedor sigue arrancando aunque nadie espere.
 */
export async function despertarVozElly(config: ConfigVoz): Promise<void> {
  try {
    await fetch(`${config.url}/v1/despertar`, {
      method: "POST",
      headers: config.clave ? { Authorization: `Bearer ${config.clave}` } : {},
      signal: AbortSignal.timeout(3_000),
      cache: "no-store",
    });
  } catch {
    /* lo normal: se corta antes de que termine de arrancar */
  }
}
