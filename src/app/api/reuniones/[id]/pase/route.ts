import { NextResponse } from "next/server";

import { consultarUna } from "@/lib/db";
import { paseDeCanal, quienEstaEnSala } from "@/server/reuniones/invitados";

/** El pase del canal para un invitado sin cuenta, ya admitido. Quien tiene cuenta usa el de su sesión. */
export async function POST(_p: Request, { params }: { params: Promise<{ id: string }> }) {
  const quien = await quienEstaEnSala((await params).id);

  if (quien?.tipo !== "invitado") return NextResponse.json({ error: "noEncontrado" }, { status: 404 });
  const pase = await paseDeCanal(quien.invitado.id);

  return pase ? NextResponse.json(pase, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "sinPase" }, { status: 502 });
}

/**
 * ¿Terminó de verdad? Un «terminar» llega por el canal, y ahí cualquiera que esté dentro puede escribirlo: antes de
 * salirse, cada navegador lo confirma aquí. Solo dice sí o no de una reunión cuyo id ya se conoce.
 */
export async function GET(_p: Request, { params }: { params: Promise<{ id: string }> }) {
  const fila = await consultarUna<{ terminada: boolean }>("SELECT estado IN ('realizada', 'cancelada') AS terminada FROM reunion WHERE id::text = $1", [(await params).id]);

  return NextResponse.json({ terminada: fila?.terminada ?? true }, { headers: { "Cache-Control": "no-store" } });
}
