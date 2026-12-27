import { NextResponse } from "next/server";

import { registrar } from "@/lib/auditoria";
import { usuarioVerificado } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { enlaceDeDocumento } from "@/lib/supabase/almacen";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Una página del expediente en papel de un estudiante. Bucket privado: enlace corto, y queda quién la abrió. */
export async function GET(_peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioVerificado();

  if (!usuario) return new NextResponse("No autorizado", { status: 401 });

  const { id } = await params;
  const pagina =
    UUID.test(id) && usuarioTienePermiso(usuario, "expedientes.leer")
      ? await consultarUna<{ ruta: string; estudiante_id: string }>(`SELECT ruta, estudiante_id FROM expediente_original WHERE id = $1 AND estudiante_id IS NOT NULL`, [id])
      : null;

  if (!pagina) return new NextResponse("No encontrado", { status: 404 });

  const enlace = await enlaceDeDocumento(pagina.ruta, 300);

  if (!enlace) return new NextResponse("No disponible", { status: 502 });
  await registrar({ usuarioId: usuario.id, accion: "expediente.original_abierto", entidad: "estudiante", entidadId: pagina.estudiante_id, datos: {} });

  const respuesta = NextResponse.redirect(enlace, 302);

  respuesta.headers.set("Cache-Control", "no-store");

  return respuesta;
}
