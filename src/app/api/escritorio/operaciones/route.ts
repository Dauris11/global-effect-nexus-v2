import { revalidatePath } from "next/cache";

import { usuarioVerificado } from "@/lib/auth";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { contextoDe } from "@/server/contabilidad/sesion";
import { accesoEscritorio, respuestaDeAcceso } from "@/server/escritorio/acceso";
import { aplicarOperacion, type RespuestaOperacion } from "@/server/escritorio/operaciones";

const MAXIMO = 25;

/** Sube, en orden, lo que se registró en la app de Windows. Cada una responde por su cuenta: una mala no frena al resto. */
export async function POST(peticion: Request) {
  const acceso = await accesoEscritorio(await usuarioVerificado(), peticion.headers);
  if ("error" in acceso) return respuestaDeAcceso(acceso.error);

  const cuerpo = (await peticion.json().catch(() => null)) as { usuarioId?: unknown; operaciones?: unknown } | null;
  if (!cuerpo || !Array.isArray(cuerpo.operaciones) || cuerpo.operaciones.length > MAXIMO) return Response.json({ error: "datos_invalidos" }, { status: 400 });
  // Lo que anotó una persona no sube con la sesión de otra: quedaría registrado a su nombre.
  if (cuerpo.usuarioId !== acceso.usuario.id) return Response.json({ error: "otra_persona" }, { status: 409 });

  const contexto = await contextoDe(acceso.usuario);
  const respuestas: RespuestaOperacion[] = [];
  // En serie: el egreso de las 10 puede depender del ingreso de las 9.
  for (const operacion of cuerpo.operaciones) respuestas.push(await aplicarOperacion(acceso.usuario, contexto, acceso.dispositivoId, operacion));

  if (respuestas.some((r) => r.estado === "aplicada")) {
    for (const ruta of ["cajas", "proveedores", "asientos", "donaciones", "combustible"]) revalidatePath(`/[locale]/contabilidad/${ruta}`, "layout");
    revalidatePath("/[locale]/solicitudes", "page");
    // Una solicitud de pago deja avisos para quien la aprueba: que salgan ya, no con el cron.
    programarDespachoCorreo();
  }
  return Response.json({ respuestas }, { headers: { "Cache-Control": "no-store" } });
}
