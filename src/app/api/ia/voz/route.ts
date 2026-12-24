import { NextRequest, NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_TROZO_VOZ } from "@/lib/voz";
import { audioDeElly, proveedorDeVoz, proveedoresDeVoz, registrarUsoVoz, resumenVozDelMes } from "@/server/ia/voz";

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
  if (!usuarioTienePermiso(usuario, "ia.usar")) {
    return NextResponse.json({ error: "sinPermiso" }, { status: 403 });
  }

  const cuerpo = (await peticion.json().catch(() => null)) as { texto?: unknown; proveedor?: unknown; voz?: unknown } | null;
  // Pedir un proveedor o una voz concretos es para comparar en Servicios y pagos: solo owner y developer.
  const compara = esRolTotal(usuario.rol) && typeof cuerpo?.proveedor === "string";
  const proveedor = compara ? proveedoresDeVoz().find((p) => p === cuerpo?.proveedor) : proveedorDeVoz();

  if (!proveedor) return NextResponse.json({ error: "sin_voz" }, { status: 503 });

  const texto = typeof cuerpo?.texto === "string" ? cuerpo.texto.trim() : "";

  if (!texto || texto.length > MAXIMO_TROZO_VOZ) {
    return NextResponse.json({ error: "texto" }, { status: 400 });
  }

  // Presupuesto de la voz (aparte del de texto): al llegar, se habla con la voz del navegador.
  if ((await resumenVozDelMes()).agotado) return NextResponse.json({ error: "sin_voz" }, { status: 503 });

  const inicio = Date.now();
  const audio = await audioDeElly(proveedor, texto, usuario.idioma, compara && typeof cuerpo?.voz === "string" ? cuerpo.voz : undefined);

  // También la fallida: sin costo, pero queda a la vista en el medidor.
  await registrarUsoVoz(usuario, { proveedor, caracteres: texto.length, latenciaMs: Date.now() - inicio, ok: Boolean(audio?.body) }).catch(
    (error) => console.error("[voz-elly] no se pudo anotar el uso", error instanceof Error ? error.message : ""),
  );

  if (!audio?.body) return NextResponse.json({ error: "fallo" }, { status: 502 });

  return new NextResponse(audio.body, {
    headers: {
      "Content-Type": audio.headers.get("content-type") ?? "audio/mpeg",
      // Es la respuesta de una persona: ni proxies ni caché compartida.
      "Cache-Control": "private, no-store",
    },
  });
}

