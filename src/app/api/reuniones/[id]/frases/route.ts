import { NextResponse } from "next/server";

import { consultarUna } from "@/lib/db";
import { quienEstaEnSala } from "@/server/reuniones/invitados";

/**
 * Una frase de las notas de Elly: lo que dijo quien la manda (cada navegador transcribe su propio micrófono). Solo
 * entra si el organizador tiene las notas activas en ese momento, y lo comprueba el INSERT, no el navegador.
 */
export async function POST(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const quien = await quienEstaEnSala(id);

  if (!quien || (quien.tipo === "usuario" && quien.usuario.suplantando)) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });
  const { texto } = (await peticion.json().catch(() => ({}))) as { texto?: string };
  const limpio = typeof texto === "string" ? texto.replace(/\s+/g, " ").trim().slice(0, 4000) : "";

  if (!limpio) return NextResponse.json({ error: "datos" }, { status: 400 });
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO reunion_transcripcion (reunion_id, usuario_id, invitado_id, texto)
     SELECT r.id, $2, $4, $3 FROM reunion r
      WHERE r.id = $1 AND r.notas_desde IS NOT NULL
        AND (SELECT count(*) FROM reunion_transcripcion t WHERE t.reunion_id = r.id) < 5000
     RETURNING id::text AS id`,
    [id, quien.tipo === "usuario" ? quien.usuario.id : null, limpio, quien.tipo === "invitado" ? quien.invitado.id : null],
  );

  return fila ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "notasApagadas" }, { status: 409 });
}
