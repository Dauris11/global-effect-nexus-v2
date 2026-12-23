import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { ipDeCabeceras, permitirFrecuencia } from "@/lib/frecuencia";
import { estadoDeEspera, pedirEntrada, reunionPorEnlace } from "@/server/reuniones/invitados";

/**
 * La sala de espera del enlace compartido. Es pública a propósito (un invitado no tiene cuenta): lo que abre es el
 * token, imposible de adivinar, y solo permite pedir entrada y preguntar por la propia. Entrar lo decide quien admite.
 */
const responder = (datos: object, status = 200) => NextResponse.json(datos, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(peticion: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!(await permitirFrecuencia(`sala-pedir:${ipDeCabeceras(peticion.headers)}`, 30, 10 * 60_000))) return responder({ error: "muchos" }, 429);
  const reunion = await reunionPorEnlace((await params).token);

  if (!reunion) return responder({ error: "noEncontrado" }, 404);
  const { nombre, conCuenta } = (await peticion.json().catch(() => ({}))) as { nombre?: unknown; conCuenta?: unknown };
  const usuario = conCuenta === true ? await usuarioVerificado() : null;

  // En «Ver como» no se pide nada en nombre de esa persona.
  if (conCuenta === true && (!usuario || usuario.suplantando)) return responder({ error: "noAutorizado" }, 401);
  const r = await pedirEntrada(reunion, usuario, typeof nombre === "string" ? nombre : "");

  return responder(r, "error" in r ? (r.error === "llena" ? 409 : 400) : 200);
}

export async function GET(peticion: Request, { params }: { params: Promise<{ token: string }> }) {
  const reunion = await reunionPorEnlace((await params).token);

  if (!reunion) return responder({ estado: "terminada" });
  const usuario = new URL(peticion.url).searchParams.has("cuenta") ? await usuarioVerificado() : null;

  return responder({ estado: await estadoDeEspera(reunion.id, usuario) });
}
