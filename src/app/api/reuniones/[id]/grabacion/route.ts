import { NextResponse } from "next/server";

import { usuarioVerificado } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { MAXIMO_PARTE_BYTES, MAXIMO_PARTES } from "@/lib/reuniones";
import { subirParteGrabacion } from "@/lib/supabase/almacen";
import { reunionDeSala } from "@/server/reuniones/sala";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Una parte de la grabación, en el cuerpo tal cual. Pasa por el servidor (y no por un enlace firmado) para que el
 * tamaño que se guarda sea el real. Las partes van EN ORDEN (`n` = la siguiente): sueltas no se reproducen, y un
 * hueco dañaría todo lo que viene detrás. Repetir la última (se cortó la respuesta) la vuelve a escribir.
 */
export async function POST(peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioVerificado();

  if (!usuario) return NextResponse.json({ error: "noAutorizado" }, { status: 401 });
  const reunion = await reunionDeSala((await params).id, usuario);

  if (!reunion?.dirige || usuario.suplantando) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });
  const url = new URL(peticion.url);
  const grabacionId = url.searchParams.get("grabacion") ?? "";
  const n = Number(url.searchParams.get("n"));

  if (!UUID.test(grabacionId) || !Number.isInteger(n) || n < 0 || n >= MAXIMO_PARTES) return NextResponse.json({ error: "datos" }, { status: 400 });
  const grabacion = await consultarUna<{ mime: string; partes: number }>(
    `SELECT mime, partes FROM reunion_grabacion
      WHERE id = $1 AND reunion_id = $2 AND grabo_id = $3 AND terminada_en IS NULL AND borrada_en IS NULL`,
    [grabacionId, reunion.id, usuario.id],
  );

  if (!grabacion) return NextResponse.json({ error: "noEncontrado" }, { status: 404 });
  if (n === grabacion.partes - 1) return NextResponse.json({ ok: true });
  if (n !== grabacion.partes) return NextResponse.json({ error: "orden" }, { status: 409 });
  const cuerpo = await peticion.blob();

  if (cuerpo.size === 0 || cuerpo.size > MAXIMO_PARTE_BYTES) return NextResponse.json({ error: "tamano" }, { status: 413 });
  if (!(await subirParteGrabacion(`${reunion.id}/${grabacionId}/${n}`, cuerpo, grabacion.mime))) return NextResponse.json({ error: "almacen" }, { status: 502 });
  await consultarUna("UPDATE reunion_grabacion SET partes = partes + 1, bytes = bytes + $2 WHERE id = $1 AND partes = $3 RETURNING id", [grabacionId, cuerpo.size, n]);

  return NextResponse.json({ ok: true });
}
