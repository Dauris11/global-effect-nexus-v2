import { NextRequest, NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_TROZO_VOZ } from "@/lib/voz";
import { configVozElly, sintetizarVozElly } from "@/server/ia/voz";

/**
 * La voz de Elly AI: recibe un trozo de su respuesta y devuelve el audio.
 *
 * El navegador nunca habla con el servidor de voz: así su dirección y su clave no
 * salen del portal, y la misma puerta del chat (sesión verificada + `ia.usar`)
 * decide quién puede gastarlo. El idioma lo pone la sesión, no la petición.
 *
 * 503 `sin_voz` significa «no hay voz propia»: el cliente pasa a la del navegador
 * y no vuelve a intentarlo en esa visita.
 */

export const maxDuration = 60;

export async function POST(peticion: NextRequest) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  if (!usuarioTienePermiso(usuario, "ia.usar")) {
    return NextResponse.json({ error: "sinPermiso" }, { status: 403 });
  }

  const config = configVozElly();

  if (!config) return NextResponse.json({ error: "sin_voz" }, { status: 503 });

  const cuerpo = (await peticion.json().catch(() => null)) as { texto?: unknown } | null;
  const texto = typeof cuerpo?.texto === "string" ? cuerpo.texto.trim() : "";

  if (!texto || texto.length > MAXIMO_TROZO_VOZ) {
    return NextResponse.json({ error: "texto" }, { status: 400 });
  }

  const audio = await sintetizarVozElly(config, texto, usuario.idioma);

  if (!audio?.body) return NextResponse.json({ error: "fallo" }, { status: 502 });

  return new NextResponse(audio.body, {
    headers: {
      "Content-Type": audio.headers.get("content-type") ?? "audio/mpeg",
      // Es la respuesta de una persona: ni proxies ni caché compartida.
      "Cache-Control": "private, no-store",
    },
  });
}
