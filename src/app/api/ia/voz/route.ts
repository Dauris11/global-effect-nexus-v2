import { after, NextRequest, NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_TROZO_VOZ } from "@/lib/voz";
import { audioDeElly, eleccionDeVoz, proveedorDeVoz, hayVozPara, registrarUsoVoz } from "@/server/ia/voz";

/**
 * La voz de Elly AI: recibe un trozo de su respuesta y devuelve el audio.
 *
 * El navegador nunca habla con el servidor de voz: así su dirección y su clave no
 * salen del portal, y la misma puerta del chat (sesión verificada + `ia.usar`)
 * decide quién puede gastarlo. El idioma lo pone la sesión, no la petición.
 *
 * Cada lectura se anota en `ai_uso_voz`, su medidor propio, y se corta al llegar a
 * `voz.presupuesto_mensual_usd`.
 *
 * 503 `sin_voz` significa «no hay voz propia (o se acabó su presupuesto)»: el cliente pasa a la del navegador
 * y no vuelve a intentarlo en esa visita.
 */

export const maxDuration = 60;

export async function POST(peticion: NextRequest) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  if (usuario.suplantando) return NextResponse.json({ error: "sinPermiso" }, { status: 409 });
  if (!usuarioTienePermiso(usuario, "ia.usar")) {
    return NextResponse.json({ error: "sinPermiso" }, { status: 403 });
  }

  const cuerpo = (await peticion.json().catch(() => null)) as { texto?: unknown } | null;
  // A la vez: cada consulta en fila se oye como silencio antes de que Elly hable.
  const [eleccion, leQuedaVoz] = await Promise.all([eleccionDeVoz(), hayVozPara(usuario.id)]);
  const proveedor = await proveedorDeVoz(eleccion);

  if (!proveedor) return NextResponse.json({ error: "sin_voz" }, { status: 503 });

  const texto = typeof cuerpo?.texto === "string" ? cuerpo.texto.trim() : "";

  if (!texto || texto.length > MAXIMO_TROZO_VOZ) {
    return NextResponse.json({ error: "texto" }, { status: 400 });
  }

  // Presupuesto de la voz (aparte del de texto) y tope diario de la persona: al llegar, se habla con la voz del navegador.
  if (!leQuedaVoz) return NextResponse.json({ error: "sin_voz" }, { status: 503 });

  const inicio = Date.now();
  const audio = await audioDeElly(proveedor, texto, usuario.idioma, eleccion[usuario.idioma]);

  // También la fallida: sin costo, pero queda a la vista en el medidor.
  const uso = { proveedor, caracteres: texto.length, latenciaMs: Date.now() - inicio, ok: Boolean(audio?.body) };

  after(() => registrarUsoVoz(usuario, uso).catch((error) => console.error("[voz-elly] no se pudo anotar el uso", error instanceof Error ? error.message : "")));

  if (!audio?.body) return NextResponse.json({ error: "fallo" }, { status: 502 });

  return new NextResponse(audio.body, {
    headers: {
      "Content-Type": audio.headers.get("content-type") ?? "audio/mpeg",
      // Es la respuesta de una persona: ni proxies ni caché compartida.
      "Cache-Control": "private, no-store",
    },
  });
}

