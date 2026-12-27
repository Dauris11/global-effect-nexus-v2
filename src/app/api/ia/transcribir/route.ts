import { after, NextRequest, NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { correrModeloCloudflare, puertaDeModelos } from "@/server/ia/cloudflare";
import { hayVozPara, proveedorDeVoz, registrarUsoVoz, segundosDeAudio } from "@/server/ia/voz";

/**
 * Dictado para navegadores sin el reconocimiento de Google (20 dic 2026). Vivaldi, Brave o Arc exponen
 * `webkitSpeechRecognition` y piden el micrófono, pero el servicio que transcribe es de Google y solo responde a
 * Chrome: falla con «network». Firefox ni lo tiene. En esos casos el navegador graba y aquí lo transcribe
 * el mismo proveedor de la voz de Elly (ElevenLabs Scribe o Whisper en Cloudflare), dentro del mismo presupuesto mensual.
 */
export const maxDuration = 60;

const MAXIMO_AUDIO = 5 * 1024 * 1024;

export async function POST(peticion: NextRequest) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  if (usuario.suplantando) return NextResponse.json({ error: "sinPermiso" }, { status: 409 });
  if (!usuarioTienePermiso(usuario, "ia.usar")) return NextResponse.json({ error: "sinPermiso" }, { status: 403 });

  const [proveedor, leQuedaVoz, datos] = await Promise.all([proveedorDeVoz(), hayVozPara(usuario.id), peticion.formData().catch(() => null)]);

  if (!proveedor) return NextResponse.json({ error: "sin_servicio" }, { status: 503 });
  if (!leQuedaVoz) return NextResponse.json({ error: "sin_servicio" }, { status: 503 });

  const audio = datos?.get("audio");

  if (!(audio instanceof File) || audio.size === 0 || audio.size > MAXIMO_AUDIO || !audio.type.startsWith("audio/")) {
    return NextResponse.json({ error: "audio" }, { status: 400 });
  }

  const respondeTexto = (texto?: string) =>
    NextResponse.json({ texto: (texto ?? "").trim().slice(0, 4000) }, { headers: { "Cache-Control": "private, no-store" } });

  const inicio = Date.now();
  // Se anota después de contestar: quien habla está esperando ver su texto.
  const anotar = (ok: boolean, dichos?: unknown) => {
    const uso = { proveedor, caracteres: 0, segundos: segundosDeAudio(dichos, audio.size), latenciaMs: Date.now() - inicio, ok };

    after(() => registrarUsoVoz(usuario, uso).catch((error) => console.error("[dictado] no se pudo anotar el uso", error instanceof Error ? error.message : "")));
  };

  if (proveedor === "cloudflare") {
    const r = await correrModeloCloudflare(
      puertaDeModelos()!,
      "@cf/openai/whisper-large-v3-turbo",
      // Sin `vad_filter`, Whisper se inventa frases en los silencios de una entrevista.
      { audio: Buffer.from(await audio.arrayBuffer()).toString("base64"), language: datos?.get("idioma") === "en" ? "en" : "es", vad_filter: true },
      45_000,
    );
    const d = (await r?.json().catch(() => null)) as { result?: { text?: string; transcription_info?: { duration?: number } } } | null;

    anotar(typeof d?.result?.text === "string", d?.result?.transcription_info?.duration);

    return typeof d?.result?.text === "string" ? respondeTexto(d.result.text) : NextResponse.json({ error: "fallo" }, { status: 502 });
  }

  const envio = new FormData();
  envio.set("model_id", "scribe_v1");
  envio.set("language_code", datos?.get("idioma") === "en" ? "eng" : "spa");
  envio.set("tag_audio_events", "false");
  envio.set("file", audio, audio.name || "dictado.webm");

  try {
    const respuesta = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!.trim() },
      body: envio,
      signal: AbortSignal.timeout(45_000),
    });

    if (!respuesta.ok) {
      anotar(false);
      console.error("[dictado] ElevenLabs respondió", respuesta.status);

      return NextResponse.json({ error: "fallo" }, { status: 502 });
    }

    const { text, words } = (await respuesta.json()) as { text?: string; words?: { end?: number }[] };

    anotar(true, words?.at(-1)?.end);

    return respondeTexto(text);
  } catch (error) {
    console.error("[dictado] no se pudo transcribir", error instanceof Error ? error.message : "");

    return NextResponse.json({ error: "fallo" }, { status: 502 });
  }
}
