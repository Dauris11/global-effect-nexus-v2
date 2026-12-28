import { NextResponse } from "next/server";

import { ipDeCabeceras, permitirFrecuencia } from "@/lib/frecuencia";
import { viajeParaElPublico } from "@/lib/viaje-publico";
import { obtenerViajePorId } from "@/server/transporte/consultas";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tope por IP. El mapa sondea cada 4 s (15 por minuto) y desde un liceo salen todos por la misma dirección: con 60 el quinto
 * teléfono se quedaba sin guagua. Solo cuentan las que llegan aquí, no las que contesta la copia de abajo.
 */
const LIMITE_POR_MINUTO = 600;
/** La respuesta es la misma para todos: la CDN la guarda este rato y cien teléfonos mirando el mapa son una sola consulta. */
const COPIA_COMPARTIDA = { "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "max-age=3" };
const VENTANA_MS = 60_000;
const SIN_COPIA = { "Cache-Control": "no-store" };

export const dynamic = "force-dynamic";

/**
 * Rastreo en vivo de un viaje. Es público a propósito (lo consume la puerta
 * `/transporte` sin sesión), así que no devuelve ids internos del chofer.
 */
export async function GET(request: Request) {
  const ip = ipDeCabeceras(request.headers);
  if (!(await permitirFrecuencia(`posicion:${ip}`, LIMITE_POR_MINUTO, VENTANA_MS))) {
    return NextResponse.json({ error: "demasiadas_peticiones" }, { status: 429, headers: SIN_COPIA });
  }

  const { searchParams } = new URL(request.url);
  const viajeId = searchParams.get("viajeId");

  if (!viajeId || !UUID.test(viajeId)) {
    return NextResponse.json({ error: "viaje_invalido" }, { status: 400, headers: SIN_COPIA });
  }

  try {
    const viaje = await obtenerViajePorId(viajeId);

    if (!viaje) {
      return NextResponse.json({ error: "no_encontrado" }, { status: 404, headers: SIN_COPIA });
    }

    return NextResponse.json(viajeParaElPublico(viaje), { headers: COPIA_COMPARTIDA });
  } catch (error) {
    console.error("[api/transporte/posicion] Error:", error);
    return NextResponse.json({ error: "error_servidor" }, { status: 500, headers: SIN_COPIA });
  }
}
