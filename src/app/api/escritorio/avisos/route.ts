import { usuarioVerificado } from "@/lib/auth";
import { avisosEscritorio } from "@/server/escritorio/avisos";
import { programarDespachoPush } from "@/server/push/despacho";

/** Avisos de la campana para la app de escritorio. Es para cualquier cuenta, no solo para quien lleva contabilidad. */
export async function GET() {
  const usuario = await usuarioVerificado();
  if (!usuario) return Response.json({ error: "sin_sesion" }, { status: 401 });
  // En «Ver como» los avisos serían de otra persona.
  if (usuario.id !== usuario.realId) return Response.json({ error: "ver_como" }, { status: 409 });

  // Con la app abierta y nadie navegando, esto es lo que mueve los recordatorios (tiene su propio freno de un minuto).
  programarDespachoPush();
  return Response.json({ usuarioId: usuario.id, ...(await avisosEscritorio(usuario.id)) }, { headers: { "Cache-Control": "private, no-store" } });
}
