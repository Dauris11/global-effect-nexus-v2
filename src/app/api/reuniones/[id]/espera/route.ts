import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { enEspera } from "@/server/reuniones/invitados";
import { reunionDeSala } from "@/server/reuniones/sala";

/** Quién espera a que lo admitan. La sala lo pregunta cada pocos segundos, solo desde quien puede admitir. */
export async function GET(_p: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  const reunion = await reunionDeSala((await params).id, usuario);

  if (!reunion?.admite) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });

  return NextResponse.json({ personas: await enEspera(reunion.id) }, { headers: { "Cache-Control": "no-store" } });
}
