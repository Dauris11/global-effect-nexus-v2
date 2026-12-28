import { leerDocumento, type LecturaDocumento } from "@/lib/ia";
import { permitirFrecuencia } from "@/lib/frecuencia";
import { parametros } from "@/server/parametros/consultas";

const UN_DIA_MS = 24 * 3_600_000;

/** Cuántos documentos puede mandar a leer una persona en un día (`asistente.lecturas_por_dia`, en Configuración). */
async function puedeLeerDocumento(usuarioId: string): Promise<boolean> {
  const tope = Number((await parametros())["asistente.lecturas_por_dia"]);
  const pasa = await permitirFrecuencia(`lecturas-ia:${usuarioId}`, tope, UN_DIA_MS);

  if (!pasa) console.warn("[ia] una cuenta llegó a su tope de lecturas del día");

  return pasa;
}

/**
 * `leerDocumento` con el tope diario de quien la pide: cada lectura cuesta dinero y una cuenta tomada no puede gastar el
 * presupuesto de todos en una noche. Vive aquí y no en `lib/ia.ts` porque ese archivo también llega al navegador. Un
 * trabajo programado, sin persona, no pasa `usuarioId`.
 */
export async function leerDocumentoConTope(
  archivo: Parameters<typeof leerDocumento>[0],
  instrucciones: string,
  peticion: string,
  { usuarioId, ...opciones }: { maxTokens?: number; usuarioId?: string },
): Promise<LecturaDocumento> {
  if (usuarioId && !(await puedeLeerDocumento(usuarioId))) return { estado: "fallo" };

  return leerDocumento(archivo, instrucciones, peticion, opciones);
}
