import { NextRequest, NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { resumenVozDelMes } from "@/server/ia/voz";

/**
 * Dictado para navegadores sin el reconocimiento de Google (20 dic 2026). Vivaldi, Brave o Arc exponen
 * `webkitSpeechRecognition` y piden el micrófono, pero el servicio que transcribe es de Google y solo responde a
 * Chrome: falla con «network». Firefox ni lo tiene. En esos casos el navegador graba y aquí lo transcribe
 * ElevenLabs Scribe con la misma clave de la voz de Elly, dentro del mismo presupuesto mensual de voz.
 */
export const maxDuration = 60;

const MAXIMO_AUDIO = 5 * 1024 * 1024;

export async function POST(peticion: NextRequest) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  if (!usuarioTienePermiso(usuario, "ia.usar")) return NextResponse.json({ error: "sinPermiso" }, { status: 403 });

  const clave = process.env.ELEVENLABS_API_KEY;

  if (!clave) return NextResponse.json({ error: "sin_servicio" }, { status: 503 });
  if ((await resumenVozDelMes()).agotado) return NextResponse.json({ error: "sin_servicio" }, { status: 503 });

  const datos = await peticion.formData().catch(() => null);
  const audio = datos?.get("audio");

  if (!(audio instanceof File) || audio.size === 0 || audio.size > MAXIMO_AUDIO || !audio.type.startsWith("audio/")) {
    return NextResponse.json({ error: "audio" }, { status: 400 });
  }

  const envio = new FormData();
  envio.set("model_id", "scribe_v1");
  envio.set("language_code", datos?.get("idioma") === "en" ? "eng" : "spa");
  envio.set("tag_audio_events", "false");
  envio.set("file", audio, audio.name || "dictado.webm");

  try {
    const respuesta = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": clave },
      body: envio,
      signal: AbortSignal.timeout(45_000),
    });

    if (!respuesta.ok) {
      console.error("[dictado] ElevenLabs respondió", respuesta.status);

      return NextResponse.json({ error: "fallo" }, { status: 502 });
    }

    const { text } = (await respuesta.json()) as { text?: string };

    return NextResponse.json({ texto: (text ?? "").trim().slice(0, 4000) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[dictado] no se pudo transcribir", error instanceof Error ? error.message : "");

    return NextResponse.json({ error: "fallo" }, { status: 502 });
  }
}
