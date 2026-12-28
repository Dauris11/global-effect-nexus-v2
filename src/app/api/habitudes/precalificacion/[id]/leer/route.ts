import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { leerPrecalificacion } from "@/server/habitudes/precalificacion";

/** Leer un récord de la cola con la IA. Ruta y no acción, por lo mismo que los expedientes en papel: no frena la subida del siguiente. */
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  // Escribe y gasta IA: en «Ver como» no se hace a nombre de otra persona (`exigirSinSuplantacion` no ve las rutas).
  if (usuario.suplantando) return NextResponse.json({ error: "sinPermiso" }, { status: 409 });
  if (!usuarioTienePermiso(usuario, "expedientes.postular") || !usuarioTienePermiso(usuario, "ia.usar")) return NextResponse.json({ error: "sinPermiso" }, { status: 403 });

  const { id } = await params;

  if (!UUID.test(id)) return NextResponse.json({ error: "noExiste" }, { status: 404 });

  const resultado = await leerPrecalificacion({ usuarioId: usuario.id, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") }, id, new URL(peticion.url).searchParams.get("releer") === "1");

  return NextResponse.json({ resultado }, { headers: { "Cache-Control": "private, no-store" } });
}
