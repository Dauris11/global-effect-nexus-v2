import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlock,
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  MessageCreateParamsNonStreaming,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";

import { limpiarEnv } from "@/lib/correos-plantillas";
import {
  ErrorModelo,
  type BloqueLlamada,
  type BloqueTexto,
  type MensajeModelo,
  type ParametrosModelo,
  type RespuestaModelo,
  type TipoErrorModelo,
} from "@/lib/gemini";

/**
 * Anthropic (Claude) con el SDK oficial. Es el proveedor de producción; en
 * desarrollo se usan los gratuitos y Claude entra solo cuando `IA_PROVEEDOR` lo
 * nombra (ver `modelo-ia.ts`).
 *
 * La forma interna del asistente ya es la de mensajes de Anthropic (`tool_use`,
 * `tool_result`, `input_schema`), así que la traducción es corta. Tres cosas propias:
 *   · **El turno del asistente vuelve intacto.** Claude piensa antes de responder y
 *     esos bloques de pensamiento tienen que reenviarse tal cual en la vuelta de una
 *     herramienta; se guardan en `crudo` del primer bloque.
 *   · **No admite forzar una herramienta** en los modelos actuales (400): se deja
 *     solo la herramienta pedida y se le pide en el sistema que la use.
 *   · **Respaldo del propio Anthropic**: si un filtro de seguridad rechaza la
 *     petición, la API la repite con otro modelo de Claude (`fallbacks: "default"`).
 *     Haiku no lo tiene: con él no se pide y el rechazo llega como `refusal`.
 */

/** Haiku, el más económico (decisión del 22 dic 2026). Se cambia con `ANTHROPIC_MODEL` (p. ej. `claude-sonnet-5-5`). */
export const MODELO_ANTHROPIC_POR_DEFECTO = "claude-haiku-5-5";

const BETA_RESPALDO = "server-side-fallback-2026-07-01";

/** El pensamiento sale del mismo presupuesto que la respuesta: por debajo de esto se cortaría un JSON. */
const MINIMO_SALIDA = 8000;

let cliente: Anthropic | null = null;

/** El texto de ejemplo de la plantilla (`[ANTHROPIC_API_KEY]`) no es una clave: contaba como puesta y Elly fallaba al preguntar. */
function claveAnthropic(): string {
  const clave = limpiarEnv(process.env.ANTHROPIC_API_KEY);

  return clave.startsWith("[") ? "" : clave;
}

/** AI Gateway de Cloudflare: dirección y pase, los dos o ninguno. */
function puertaCloudflare(): { url: string; pase: string } | null {
  const url = limpiarEnv(process.env.CLOUDFLARE_AI_GATEWAY_URL).replace(/\/+$/, "");
  const pase = limpiarEnv(process.env.CLOUDFLARE_AI_GATEWAY_TOKEN);

  return url && pase ? { url, pase } : null;
}

function clienteAnthropic(): Anthropic {
  const clave = claveAnthropic();
  const puerta = puertaCloudflare();

  if (!clave && !puerta) {
    throw new ErrorModelo("sin_clave", "Falta ANTHROPIC_API_KEY o el AI Gateway de Cloudflare");
  }

  // Por la puerta de Cloudflare hay tope de gasto y registro de uso. Sin clave propia, Cloudflare pone la suya y cobra de su
  // saldo: para eso la petición no puede llevar ninguna credencial de Anthropic, y por eso las cabeceras van en `null` (el
  // SDK exige un `apiKey`, que no sale). La clave propia va en `x-api-key`: Cloudflare no reconoce la de `Authorization`, que es
  // donde la pone el SDK, y cobraría de su saldo. El contenido no se guarda allá: Elly recibe cédulas, notas y expedientes.
  cliente ??= new Anthropic({
    apiKey: clave || "la-pone-cloudflare",
    ...(puerta && {
      baseURL: puerta.url,
      authToken: null,
      defaultHeaders: {
        "cf-aig-authorization": `Bearer ${puerta.pase}`,
        "cf-aig-collect-log-payload": "false",
        Authorization: null,
        "x-api-key": clave || null,
      },
    }),
  });

  return cliente;
}

export const hayClaveAnthropic = () => claveAnthropic() !== "" || puertaCloudflare() !== null;

/** Un modelo guardado de otro proveedor se ignora: daría 404 en cada pregunta. */
export function modeloAnthropic(solicitado?: string | null): string {
  if (solicitado?.startsWith("claude-")) return solicitado;

  return process.env.ANTHROPIC_MODEL?.trim() || MODELO_ANTHROPIC_POR_DEFECTO;
}

// ── Petición ─────────────────────────────────────────────────────────────────

function contenidoDe(m: MensajeModelo): string | BetaContentBlockParam[] {
  if (typeof m.content === "string") return m.content;

  // Turno del asistente que vino de Claude: se reenvía exactamente como llegó.
  if (m.role === "assistant" && m.content.some((b) => "crudo" in b && b.crudo)) {
    return m.content.flatMap((b) => ("crudo" in b && b.crudo ? (b.crudo as BetaContentBlockParam[]) : []));
  }

  return m.content.map((b): BetaContentBlockParam => {
    if (b.type === "text") return { type: "text", text: b.text };
    if (b.type === "tool_use") return { type: "tool_use", id: b.id, name: b.name, input: b.input };
    if (b.type === "tool_result") {
      return { type: "tool_result", tool_use_id: b.tool_use_id, content: b.content, is_error: b.is_error };
    }

    return b.mime === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b.base64 } }
      : {
          type: "image",
          source: {
            type: "base64",
            media_type: b.mime as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
            data: b.base64,
          },
        };
  });
}

export function construirPeticionAnthropic(p: ParametrosModelo): MessageCreateParamsNonStreaming {
  const herramientas = p.forzar ? (p.tools ?? []).filter((h) => h.name === p.forzar) : (p.tools ?? []);
  const aviso = p.forzar ? `Responde únicamente llamando a la herramienta «${p.forzar}».` : "";
  const sistema = [p.system, aviso].filter(Boolean).join("\n\n");

  return {
    model: p.model,
    max_tokens: Math.max(p.max_tokens, MINIMO_SALIDA),
    ...(sistema ? { system: sistema } : {}),
    messages: p.messages.map((m): BetaMessageParam => ({ role: m.role, content: contenidoDe(m) })),
    ...(herramientas.length
      ? {
          tools: herramientas.map((h) => ({ name: h.name, description: h.description, input_schema: h.input_schema })),
          tool_choice: { type: "auto" as const },
        }
      : {}),
    // Respuestas cortas (JSON, cartas) piensan poco; el chat, algo más.
    output_config: { effort: p.max_tokens < 4096 ? "low" : "medium" },
    ...(p.model.startsWith("claude-haiku") ? {} : { betas: [BETA_RESPALDO], fallbacks: "default" as const }),
  };
}

// ── Respuesta ────────────────────────────────────────────────────────────────

export function respuestaDeMensajeAnthropic(m: BetaMessage): RespuestaModelo {
  const content: (BloqueTexto | BloqueLlamada)[] = [];

  for (const b of m.content as BetaContentBlock[]) {
    if (b.type === "text") content.push({ type: "text", text: b.text });
    else if (b.type === "tool_use") {
      content.push({ type: "tool_use", id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> });
    }
  }

  // Todo el turno (pensamiento y cambios de modelo incluidos) viaja en el primer bloque.
  if (content[0]) content[0].crudo = m.content;

  const stop_reason: RespuestaModelo["stop_reason"] =
    m.stop_reason === "tool_use"
      ? "tool_use"
      : m.stop_reason === "refusal"
        ? "refusal"
        : m.stop_reason === "max_tokens"
          ? "max_tokens"
          : "end_turn";

  return {
    content,
    stop_reason,
    usage: {
      input_tokens: m.usage.input_tokens,
      output_tokens: m.usage.output_tokens,
      cache_read_input_tokens: m.usage.cache_read_input_tokens ?? 0,
    },
  };
}

// ── Errores ──────────────────────────────────────────────────────────────────

function tipoDeError(error: unknown): TipoErrorModelo {
  if (error instanceof Anthropic.RateLimitError) return "limite";
  // Sin saldo en Cloudflare: 402, o 403 con este texto. Va antes que el 403 de abajo, que es «clave mala».
  if (error instanceof Anthropic.APIError && (error.status === 402 || /insufficient.*(balance|credits)/i.test(error.message))) {
    return "limite";
  }
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return "sin_clave";
  }
  // Sin saldo llega como 400: para el respaldo es lo mismo que un límite.
  if (error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.message)) return "limite";

  return "fallo";
}

function traducirError(error: unknown): never {
  if (error instanceof ErrorModelo) throw error;

  const mensaje = error instanceof Error ? error.message : String(error);

  throw new ErrorModelo(tipoDeError(error), `Anthropic: ${mensaje.slice(0, 500)}`);
}

// ── Llamadas ─────────────────────────────────────────────────────────────────

export async function llamarAnthropic(p: ParametrosModelo): Promise<RespuestaModelo> {
  try {
    const mensaje = await clienteAnthropic().beta.messages.create(construirPeticionAnthropic(p), { timeout: 90_000 });

    return respuestaDeMensajeAnthropic(mensaje);
  } catch (error) {
    traducirError(error);
  }
}

export function flujoAnthropic(p: ParametrosModelo): {
  alTexto: (aviso: (texto: string) => void) => void;
  final: () => Promise<RespuestaModelo>;
} {
  let aviso: ((texto: string) => void) | null = null;

  return {
    alTexto: (f) => {
      aviso = f;
    },
    async final() {
      try {
        const flujo = clienteAnthropic().beta.messages.stream(construirPeticionAnthropic(p));

        flujo.on("text", (texto) => aviso?.(texto));

        return respuestaDeMensajeAnthropic(await flujo.finalMessage());
      } catch (error) {
        traducirError(error);
      }
    },
  };
}
