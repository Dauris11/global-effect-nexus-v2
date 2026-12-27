import { NextResponse } from "next/server";

import { anotarSesion, invitadoDeCookie, quienEstaEnSala } from "@/server/reuniones/invitados";
import { firmarPase, llamarSfu, paseValido, sfuConfigurado, type RespuestaSfu } from "@/server/reuniones/sfu";

export const maxDuration = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PISTA = /^[\w-]{4,60}$/;
const MID = /^[\w-]{1,16}$/;
const CAPAS = ["a", "b"];
const LARGO_SDP = 400_000;

type Cuerpo = {
  op?: string;
  sesion?: string;
  pase?: string;
  sdp?: string;
  pistas?: { mid?: string; nombre?: string; sesion?: string; ver?: string; capa?: string }[];
};

const mal = (error: string, status = 400) => NextResponse.json({ error }, { status });
const pasar = (r: RespuestaSfu) => NextResponse.json(r.datos, { status: r.estado >= 200 && r.estado < 300 ? 200 : r.estado, headers: { "Cache-Control": "no-store" } });

/**
 * Lo único que el navegador puede pedirle al servidor de video. Abrir una sesión pide poder entrar a esta reunión (convocado o invitado admitido); lo
 * demás va con el pase firmado de esa sesión (ver `sfu.ts`), que solo se da aquí; el de un invitado vale mientras siga admitido.
 */
export async function POST(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!sfuConfigurado() || !UUID.test(id)) return mal("noEncontrado", 404);
  const c = (await peticion.json().catch(() => ({}))) as Cuerpo;

  if (c.op === "sesion") {
    const recienEntrado = paseValido(c.pase, "segunda", id, c.sesion);

    const quien = recienEntrado ? null : await quienEstaEnSala(id);

    if (!recienEntrado && !quien) return mal("noEncontrado", 404);
    const invitado = quien?.tipo === "invitado" ? quien.invitado : null;
    const r = await llamarSfu("POST", "sessions/new");
    const sesion = r.datos.sessionId;

    if (r.estado !== 201 || typeof sesion !== "string") return mal("servidor_video", 502);
    if (invitado && !(await anotarSesion(invitado.id, sesion))) return mal("noEncontrado", 404);

    return NextResponse.json({ sesion, dueno: firmarPase(invitado ? "invitado" : "dueno", id, sesion), ver: firmarPase("ver", id, sesion), ...(!recienEntrado && !invitado && { segunda: firmarPase("segunda", id, sesion) }) }, { headers: { "Cache-Control": "no-store" } });
  }

  const { sesion, pase, sdp } = c;

  if (!paseValido(pase, "dueno", id, sesion) && !(paseValido(pase, "invitado", id, sesion) && (await invitadoDeCookie(id))?.estado === "admitido")) return mal("pase", 403);
  const pistas = Array.isArray(c.pistas) ? c.pistas : [];
  const conSdp = typeof sdp === "string" && sdp.length > 0 && sdp.length < LARGO_SDP;

  if (c.op === "responder") return conSdp ? pasar(await llamarSfu("PUT", `sessions/${sesion}/renegotiate`, { sessionDescription: { type: "answer", sdp } })) : mal("datos");
  if (pistas.length === 0 || pistas.length > 64) return mal("datos");

  if (c.op === "publicar") {
    if (!conSdp || !pistas.every((p) => MID.test(p.mid ?? "") && PISTA.test(p.nombre ?? ""))) return mal("datos");

    return pasar(await llamarSfu("POST", `sessions/${sesion}/tracks/new`, { sessionDescription: { type: "offer", sdp }, tracks: pistas.map((p) => ({ location: "local", mid: p.mid, trackName: p.nombre })) }));
  }
  if (c.op === "suscribir") {
    // Cada pista tiene que ser de alguien de ESTA reunión: lo dice su pase `ver`.
    if (!pistas.every((p) => paseValido(p.ver, "ver", id, p.sesion) && PISTA.test(p.nombre ?? "") && (p.capa === undefined || CAPAS.includes(p.capa)))) return mal("datos");

    return pasar(
      await llamarSfu("POST", `sessions/${sesion}/tracks/new`, {
        tracks: pistas.map((p) => ({ location: "remote", sessionId: p.sesion, trackName: p.nombre, ...(p.capa && { simulcast: { preferredRid: p.capa, priorityOrdering: "asciibetical", ridNotAvailable: "asciibetical" } }) })),
      }),
    );
  }
  if (!pistas.every((p) => MID.test(p.mid ?? ""))) return mal("datos");
  if (c.op === "capa") {
    if (!pistas.every((p) => CAPAS.includes(p.capa ?? ""))) return mal("datos");

    return pasar(await llamarSfu("PUT", `sessions/${sesion}/tracks/update`, { tracks: pistas.map((p) => ({ mid: p.mid, simulcast: { preferredRid: p.capa } })) }));
  }
  if (c.op === "cerrar") return pasar(await llamarSfu("PUT", `sessions/${sesion}/tracks/close`, { tracks: pistas.map((p) => ({ mid: p.mid })), force: true }));

  return mal("datos");
}
