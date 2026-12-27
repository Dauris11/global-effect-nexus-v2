import type { PoolClient } from "pg";

import { consultar, consultarUna } from "@/lib/db";
import { ESTABILIDAD_VOZ_ELLY, SIMILITUD_VOZ_ELLY, VELOCIDAD_VOZ_ELLY, VOCES_CLOUDFLARE, type EleccionVoz, type ProveedorVoz } from "@/lib/voz";
import { correrModeloCloudflare, puertaDeModelos } from "@/server/ia/cloudflare";
import { parametros } from "@/server/parametros/consultas";

/**
 * Voz propia de Elly AI, de dos proveedores (cómo se elige: `docs/referencia/voz-elly/README.md`):
 * ElevenLabs por API, o Cloudflare con el pase de Claude (decisión del 24 dic 2026: gratis con el uso actual).
 *
 * Sin ninguno no hay voz propia y el navegador pone la suya: el portal no depende de ellos para funcionar.
 */

export function proveedoresDeVoz(): ProveedorVoz[] {
  return [...(process.env.ELEVENLABS_API_KEY?.trim() ? ["elevenlabs" as const] : []), ...(puertaDeModelos() ? ["cloudflare" as const] : [])];
}

/** Claves en `parametro_institucional`. No están en `src/lib/parametros.ts`: se eligen oyendo, no escribiendo un valor. */
export const CLAVES_VOZ = { proveedor: "voz.proveedor", es: "voz.cloudflare.es", en: "voz.cloudflare.en" } as const;

/** Lo elegido en Ajustes de Elly, tal cual, sin mirar si este servidor puede usarlo. */
export async function eleccionDeVoz(): Promise<EleccionVoz> {
  const filas = await consultar<{ clave: string; valor: string }>(`SELECT clave, valor FROM public.parametro_institucional WHERE clave = ANY($1)`, [
    Object.values(CLAVES_VOZ),
  ]).catch(() => []);
  const valor = (clave: string) => filas.find((f) => f.clave === clave)?.valor;
  const voz = (idioma: "es" | "en", deEntorno: string | undefined) =>
    [valor(CLAVES_VOZ[idioma]), deEntorno?.trim()].find((v) => VOCES_CLOUDFLARE[idioma].some((x) => x.id === v)) ?? VOCES_CLOUDFLARE[idioma][0].id;
  const proveedor = [valor(CLAVES_VOZ.proveedor), process.env.VOZ_PROVEEDOR?.trim()].find((p) => p === "elevenlabs" || p === "cloudflare");

  return { proveedor: proveedor ?? null, es: voz("es", process.env.CLOUDFLARE_VOZ_ES), en: voz("en", process.env.CLOUDFLARE_VOZ_EN) };
}

/** Guarda la voz de un idioma; `false` si no existe en ese idioma. Solo se eligen las de Cloudflare (24 dic 2026): ElevenLabs queda de respaldo hasta que el pase esté en Vercel. */
export async function guardarVozEn(cliente: Pick<PoolClient, "query">, idioma: "es" | "en", voz: string, por: string): Promise<boolean> {
  if (!VOCES_CLOUDFLARE[idioma]?.some((v) => v.id === voz)) return false;

  for (const [clave, valor] of [
    [CLAVES_VOZ.proveedor, "cloudflare"],
    [CLAVES_VOZ[idioma], voz],
  ])
    await cliente.query(
      `INSERT INTO public.parametro_institucional (clave, valor, actualizado_por, actualizado_en) VALUES ($1, $2, $3, now())
       ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_por = EXCLUDED.actualizado_por, actualizado_en = now()`,
      [clave, valor, por],
    );

  return true;
}

/** El elegido si está listo aquí; si no, el que haya, ElevenLabs primero para no cambiar la voz sin que nadie lo decida. */
export async function proveedorDeVoz(eleccion?: EleccionVoz): Promise<ProveedorVoz | null> {
  const listos = proveedoresDeVoz();
  const elegido = (eleccion ?? (await eleccionDeVoz())).proveedor;

  return listos.find((p) => p === elegido) ?? listos[0] ?? null;
}

/** Precio publicado de Aura 2 por carácter. No descuenta la cuota gratis diaria: el medidor muestra de más, nunca de menos. */
const PRECIO_CARACTER_CLOUDFLARE = 0.00003;

type ConfigVoz = { clave: string; vozId: string; modelo: string };

/**
 * Voz por defecto: «Sarah», premade de la biblioteca, disponible en toda cuenta y natural en
 * los dos idiomas con Multilingual v2. Se cambia con `ELEVENLABS_VOZ_ID` sin tocar código.
 */
const VOZ_POR_DEFECTO = "EXAVITQu4vr4xnSDxMaL";

/**
 * Los ids de modelo de ElevenLabs van con guiones bajos (`eleven_flash_v2_5`). Uno mal escrito
 * (p. ej. `eleven_multilingual_v2.5`) hace que TODA lectura falle con 400 y Elly quede con la
 * voz del navegador sin que nadie lo note: mejor caer al modelo por defecto.
 */
function modeloValido(modelo: string | undefined): string {
  return modelo && /^eleven_[a-z0-9_]+$/.test(modelo) ? modelo : "eleven_multilingual_v2";
}

function configVozElly(): ConfigVoz | null {
  const clave = process.env.ELEVENLABS_API_KEY?.trim();

  if (!clave) return null;

  return {
    clave,
    // Se aceptan los dos nombres: los del portal y los de la guía de ElevenLabs.
    vozId: (process.env.ELEVENLABS_VOZ_ID || process.env.ELEVENLABS_VOICE_ID)?.trim() || VOZ_POR_DEFECTO,
    // En producción se usa Flash v2.5 (la mitad de créditos y más rápido); el defecto queda en Multilingual v2.
    modelo: modeloValido((process.env.ELEVENLABS_MODELO || process.env.ELEVENLABS_MODEL_ID)?.trim()),
  };
}

/**
 * `language_code` solo lo aceptan los modelos v2.5 (Flash/Turbo): a Multilingual v2 le
 * devuelve error, y él ya detecta el idioma del texto.
 */
function aceptaCodigoDeIdioma(modelo: string): boolean {
  return /_v2_5$|_v3$/.test(modelo);
}

/**
 * Un trozo de texto convertido en audio MP3, o `null` si ElevenLabs falla o tarda.
 * El texto nunca se registra: son respuestas de Elly con datos de personas.
 */
async function sintetizarVozElly(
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
          ...(aceptaCodigoDeIdioma(config.modelo) ? { language_code: idioma } : {}),
          voice_settings: {
            stability: ESTABILIDAD_VOZ_ELLY,
            similarity_boost: SIMILITUD_VOZ_ELLY,
            style: 0,
            speed: VELOCIDAD_VOZ_ELLY,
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

async function sintetizarConCloudflare(texto: string, idioma: "es" | "en", voz: string): Promise<Response | null> {
  const puerta = puertaDeModelos();

  if (!puerta) return null;
  const voces = VOCES_CLOUDFLARE[idioma];
  const elegida = (voces.find((v) => v.id === voz) ?? voces[0]).id;
  const r = await correrModeloCloudflare(puerta, `@cf/deepgram/aura-2-${idioma}`, { text: texto, speaker: elegida, encoding: "mp3" }, 20_000);

  // Un JSON con 200 no es audio: sin esto el navegador intentaría reproducirlo y Elly se quedaría muda.
  if (!r?.body || r.headers.get("content-type")?.includes("json")) {
    if (r) console.error("[voz-elly] Cloudflare no devolvió audio");

    return null;
  }

  return r;
}

/** El audio de un trozo con el proveedor pedido, o `null` si falla. */
export async function audioDeElly(proveedor: ProveedorVoz, texto: string, idioma: "es" | "en", voz: string): Promise<Response | null> {
  if (proveedor === "cloudflare") return sintetizarConCloudflare(texto, idioma, voz);
  const config = configVozElly();

  return config && sintetizarVozElly(config, texto, idioma);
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
      // Las transcripciones van con cero caracteres: suman costo, no lecturas.
      `SELECT count(*) FILTER (WHERE ok AND caracteres > 0) AS lecturas,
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
  const agotado = costoUsd >= presupuestoUsd;

  return {
    lecturas: Number(fila?.lecturas ?? 0),
    caracteres: Number(fila?.caracteres ?? 0),
    personas: Number(fila?.personas ?? 0),
    costoUsd,
    presupuestoUsd,
    porcentaje: presupuestoUsd > 0 ? Math.min(100, Math.round((costoUsd / presupuestoUsd) * 100)) : 100,
    agotado,
  };
}

/**
 * Anota una lectura con su costo estimado: los dos proveedores cobran por carácter cuando
 * devuelve audio. Una lectura fallida se anota sin costo, para ver los fallos.
 */
export async function registrarUsoVoz(
  usuario: { id: string; rol: string },
  datos: { proveedor: ProveedorVoz; caracteres: number; latenciaMs: number; ok: boolean; /** Transcribir: se cobra por tiempo de audio. */ segundos?: number; enVivo?: boolean },
) {
  const valores = await parametros();
  const precio = datos.proveedor === "cloudflare" ? PRECIO_CARACTER_CLOUDFLARE : Number(valores["voz.precio_caracter_usd"]);
  const porSegundo = PRECIO_HORA_TRANSCRIBIR[datos.enVivo ? "en_vivo" : datos.proveedor] / 3600;
  const costo = datos.ok ? datos.caracteres * precio + (datos.segundos ?? 0) * porSegundo : 0;

  await consultar(
    `INSERT INTO public.ai_uso_voz (usuario_id, rol, caracteres, latencia_ms, ok, costo_usd)
     VALUES ($1, $2, $3, $4, $5, round($6::numeric, 6))`,
    [usuario.id, usuario.rol, datos.caracteres, datos.latenciaMs, datos.ok, costo],
  );
}

/** USD por hora de audio, tarifas publicadas (dic 2026): Scribe por lotes, Scribe en vivo y Whisper turbo. */
const PRECIO_HORA_TRANSCRIBIR = { elevenlabs: 0.2, en_vivo: 0.22, cloudflare: 0.0308 } as const;

/**
 * Un pase abre una conexión que ya no pasa por aquí y no se sabe lo que dura. Lo pide igual el micrófono del chat que una
 * entrevista (y cada reconexión), así que se anota un dictado medio: una entrevista larga queda por debajo de lo real.
 */
export const SEGUNDOS_POR_PASE = 5 * 60;

/** Lo que dura un audio según quien lo transcribió o, si no lo dice, según su peso (voz comprimida a 32 kbps). */
export const segundosDeAudio = (dichos: unknown, bytes: number): number => (typeof dichos === "number" && dichos > 0 ? dichos : bytes / 4000);

/** Parte del presupuesto del mes que puede gastar una sola persona en un día: que nadie deje sin voz a los demás. */
export const PARTE_DIARIA_VOZ = 0.2;

/** ¿Le queda voz a esta persona? Mira el presupuesto del mes y lo que ella lleva gastado hoy (día de RD). */
export async function hayVozPara(usuarioId: string): Promise<boolean> {
  const [mes, hoy] = await Promise.all([
    resumenVozDelMes(),
    consultarUna<{ costo: string }>(
      `SELECT COALESCE(SUM(costo_usd), 0) AS costo FROM public.ai_uso_voz
        WHERE usuario_id = $1
          AND created_at >= (date_trunc('day', now() AT TIME ZONE 'America/Santo_Domingo') AT TIME ZONE 'America/Santo_Domingo')`,
      [usuarioId],
    ).catch(() => null),
  ]);

  return !mes.agotado && Number(hoy?.costo ?? 0) < mes.presupuestoUsd * PARTE_DIARIA_VOZ;
}
