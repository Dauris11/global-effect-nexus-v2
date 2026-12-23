import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { consultar } from "@/lib/db";
import { quienEstaEnSala } from "@/server/reuniones/invitados";
import { asistenciaDeReunion, reunionDeSala, SQL_MARCAR_ASISTENCIA } from "@/server/reuniones/sala";

/** La lista en vivo, para quien dirige la reunión. */
export async function GET(_p: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  const reunion = await reunionDeSala((await params).id, usuario);

  if (!reunion?.dirige) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });

  return NextResponse.json({ filas: await asistenciaDeReunion(reunion.id) }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Entrada, latido y salida de la sala. Es una ruta y no una acción porque la salida se manda con `sendBeacon` al
 * cerrar la pestaña. Quién es sale de la SESIÓN: el cuerpo solo trae el evento y la clave de esa pestaña, así nadie
 * puede marcar presente a otra persona. En «Ver como» no se anota nada: no es esa persona quien está en la sala.
 */
export async function POST(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { evento, sesion } = (await peticion.json().catch(() => ({}))) as { evento?: string; sesion?: string };
  const quien = await quienEstaEnSala(id, evento === "sale");

  if (!quien) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });
  if (quien.tipo === "usuario" && quien.usuario.suplantando) return NextResponse.json({ ok: true });

  if (typeof sesion !== "string" || !/^[\w-]{4,40}$/.test(sesion) || !["entra", "late", "sale"].includes(evento ?? "")) {
    return NextResponse.json({ error: "datos" }, { status: 400 });
  }

  if (quien.tipo === "invitado") {
    await consultar(
      `UPDATE reunion_invitado SET entro_en = coalesce(entro_en, now()), ultimo_latido = now(), salio_en = CASE WHEN $2 = 'sale' THEN now() END WHERE id = $1`,
      [quien.invitado.id, evento],
    );

    return NextResponse.json({ ok: true });
  }
  const { reunion, usuario } = quien;

  // Un latido después de una salida (volvió de un corte) reabre la entrada; una salida repetida no la mueve.
  await consultar(
    `INSERT INTO reunion_entrada (reunion_id, usuario_id, sesion, salio_en)
     VALUES ($1, $2, $3, CASE WHEN $4 = 'sale' THEN now() END)
     ON CONFLICT (reunion_id, usuario_id, sesion) DO UPDATE
       SET ultimo_latido = now(), salio_en = CASE WHEN $4 = 'sale' THEN now() END`,
    [reunion.id, usuario.id, sesion, evento],
  );
  if (evento !== "entra") await consultar(SQL_MARCAR_ASISTENCIA, [reunion.id]);

  return NextResponse.json({ ok: true });
}
