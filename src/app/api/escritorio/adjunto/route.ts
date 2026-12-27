import { usuarioVerificado } from "@/lib/auth";
import { accesoEscritorio, respuestaDeAcceso } from "@/server/escritorio/acceso";
import { guardarAdjunto, MAXIMO_FOTO } from "@/server/escritorio/adjuntos";
import { puedeOperar, TIPOS_OPERACION, type TipoOperacion } from "@/server/escritorio/operaciones";

/** Recibe la foto de un registro hecho sin internet, antes que el registro. */
export async function POST(peticion: Request) {
  const acceso = await accesoEscritorio(await usuarioVerificado(), peticion.headers);
  if ("error" in acceso) return respuestaDeAcceso(acceso.error);

  const tipo = peticion.headers.get("x-operacion-tipo") as TipoOperacion;
  if (!TIPOS_OPERACION.includes(tipo) || !puedeOperar(acceso.usuario, tipo)) return Response.json({ error: "no_permitido" }, { status: 422 });
  if (Number(peticion.headers.get("content-length") ?? 0) > MAXIMO_FOTO) return Response.json({ error: "foto_invalida" }, { status: 422 });

  const r = await guardarAdjunto(acceso.usuario.id, tipo, peticion.headers.get("x-operacion") ?? "", new Uint8Array(await peticion.arrayBuffer()));
  if ("error" in r) return Response.json(r, { status: r.error === "error" ? 502 : 422 });
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
