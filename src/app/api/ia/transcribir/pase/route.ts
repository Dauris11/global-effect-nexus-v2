import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { proveedorDeVoz, resumenVozDelMes } from "@/server/ia/voz";

/**
 * Pase de un solo uso para la transcripción EN VIVO de la entrevista (Scribe v2 Realtime, 21 dic 2026). El navegador
 * abre la conexión con ElevenLabs directamente y va recibiendo el texto mientras la persona habla; la clave de
 * ElevenLabs nunca sale del servidor: solo este pase, que vale una conexión y caduca a los 15 minutos. Mismas reglas
 * que `/api/ia/transcribir`: sesión con segundo paso, `ia.usar` y el presupuesto mensual de voz.
 */
export async function POST() {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  if (!usuarioTienePermiso(usuario, "ia.usar")) return NextResponse.json({ error: "sinPermiso" }, { status: 403 });

  const clave = process.env.ELEVENLABS_API_KEY;

  // Con la voz en Cloudflare no hay pase en vivo: el navegador graba tramos de 20 s y los transcribe la otra ruta.
  if (!clave || (await proveedorDeVoz()) !== "elevenlabs") return NextResponse.json({ error: "sin_servicio" }, { status: 503 });
  if ((await resumenVozDelMes()).agotado) return NextResponse.json({ error: "sin_servicio" }, { status: 503 });

  try {
    const r = await fetch("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe", {
      method: "POST",
      headers: { "xi-api-key": clave },
      signal: AbortSignal.timeout(10_000),
    });
    const { token } = (await r.json().catch(() => ({}))) as { token?: string };

    if (!r.ok || typeof token !== "string") return NextResponse.json({ error: "fallo" }, { status: 502 });

    return NextResponse.json({ token }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "fallo" }, { status: 502 });
  }
}
