import { usuarioVerificado } from "@/lib/auth";
import { accesoEscritorio, respuestaDeAcceso } from "@/server/escritorio/acceso";
import { copiaDeTrabajo } from "@/server/escritorio/copia";

/** Lo que la app de Windows guarda para trabajar sin internet. 304 si no cambió desde la última vez. */
export async function GET(peticion: Request) {
  const acceso = await accesoEscritorio(await usuarioVerificado(), peticion.headers);
  if ("error" in acceso) return respuestaDeAcceso(acceso.error);

  const { copia, version } = await copiaDeTrabajo(acceso.usuario);
  const cabeceras = { "Cache-Control": "private, no-store", "X-Version-Copia": version };
  if (peticion.headers.get("x-version-copia") === version) return new Response(null, { status: 204, headers: cabeceras });
  return Response.json(copia, { headers: cabeceras });
}
