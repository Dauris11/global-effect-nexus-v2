import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { esServicioDePush } from "@/lib/push-servicios";
import { desactivarSuscripcionPush, registrarSuscripcionPush } from "@/server/compartidos/notificaciones";
import { recortarSuscripciones } from "@/server/push/suscripciones";

/**
 * Guarda (POST) o quita (DELETE) la suscripción de Web Push del navegador de quien tiene sesión. Solo toca
 * filas de la propia cuenta: el usuario sale de la sesión, nunca del cuerpo de la petición.
 */
export async function POST(peticion: Request) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ ok: false }, { status: 401 });

  const datos = (await peticion.json().catch(() => null)) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
  const endpoint = datos?.endpoint ?? "";

  if (!esServicioDePush(endpoint) || !datos?.keys?.p256dh || !datos.keys.auth || endpoint.length > 1000) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Con «Ver como usuario…» la suscripción es del developer real, no de la persona suplantada.
  await registrarSuscripcionPush(usuario.realId, {
    endpoint,
    p256dh: datos.keys.p256dh,
    auth: datos.keys.auth,
    userAgent: peticion.headers.get("user-agent")?.slice(0, 300) ?? undefined,
  });
  await recortarSuscripciones(usuario.realId);

  return NextResponse.json({ ok: true });
}

export async function DELETE(peticion: Request) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ ok: false }, { status: 401 });

  const datos = (await peticion.json().catch(() => null)) as { endpoint?: string } | null;

  if (datos?.endpoint) await desactivarSuscripcionPush(datos.endpoint, usuario.id);

  return NextResponse.json({ ok: true });
}
