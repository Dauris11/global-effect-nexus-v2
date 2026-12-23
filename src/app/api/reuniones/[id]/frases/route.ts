import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { reunionDeSala } from "@/server/reuniones/sala";

/**
 * Una frase de las notas de Elly: lo que dijo quien la manda (cada navegador transcribe su propio micrófono). Solo
 * entra si el organizador tiene las notas activas en ese momento, y lo comprueba el INSERT, no el navegador.
 */
export async function POST(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  const reunion = await reunionDeSala((await params).id, usuario);

  if (!reunion || usuario.suplantando) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });
  const { texto } = (await peticion.json().catch(() => ({}))) as { texto?: string };
  const limpio = typeof texto === "string" ? texto.replace(/\s+/g, " ").trim().slice(0, 4000) : "";

  if (!limpio) return NextResponse.json({ error: "datos" }, { status: 400 });
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO reunion_transcripcion (reunion_id, usuario_id, texto)
     SELECT r.id, $2, $3 FROM reunion r
      WHERE r.id = $1 AND r.notas_desde IS NOT NULL
        AND (SELECT count(*) FROM reunion_transcripcion t WHERE t.reunion_id = r.id) < 5000
     RETURNING id::text AS id`,
    [reunion.id, usuario.id, limpio],
  );

  return fila ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "notasApagadas" }, { status: 409 });
}
