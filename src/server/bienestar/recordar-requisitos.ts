import { mesLargo } from "@/lib/fechas";
import { consultar } from "@/lib/db";
import { planillaDelMes } from "@/server/bienestar/consultas";
import { listaDeReunion, situacionDeReunion } from "@/server/bienestar/reunion-mensual";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/** Escribir a los becados a los que les falta el servicio o la reunión de un mes. Lo propone Elly y lo aprueba una persona. */
export type Requisito = "servicio" | "reunion";

export const esRequisito = (v: unknown): v is Requisito => v === "servicio" || v === "reunion";

const clave = (que: Requisito, mes: string, usuarioId: string) => `elly:${que}:${mes}:${usuarioId}`;

/** El mensaje exacto que recibe el estudiante: la tarjeta de aprobación enseña este mismo texto. */
export function mensajeDeRequisito(que: Requisito, mes: string, idioma: "es" | "en"): { titulo: string; mensaje: string } {
  const m = mesLargo(mes, idioma);

  if (idioma === "en") {
    return que === "servicio"
      ? { titulo: "Your monthly service is missing", mensaje: `We have no record of your service for ${m}. If you did it or had a reason, write to Administration.` }
      : { titulo: "You missed the monthly meeting", mensaje: `We have no record of you at the ${m} meeting. If you were there or had a reason, write to Administration.` };
  }

  return que === "servicio"
    ? { titulo: "Falta tu servicio del mes", mensaje: `No tenemos registrado tu servicio de ${m}. Si lo hiciste o tuviste un motivo, escríbele a Administración.` }
    : { titulo: "Faltaste a la reunión del mes", mensaje: `No tenemos registrada tu asistencia a la reunión de ${m}. Si estuviste o tuviste un motivo, escríbele a Administración.` };
}

/** Quiénes no cumplieron, no tienen excusa, tienen cuenta activa y no han recibido ya este mensaje. */
export async function sinRequisito(que: Requisito, mes: string): Promise<{ usuario_id: string; idioma: "es" | "en" }[]> {
  // A nadie se le dice que faltó a una reunión que no se ha celebrado o que no hubo.
  const faltan =
    que === "servicio"
      ? (await planillaDelMes(mes)).filter((f) => !f.hizo_servicio && !f.servicio_excusado).map((f) => f.estudiante_id)
      : (await situacionDeReunion(mes)) === "celebrada"
        ? (await listaDeReunion(mes)).filter((c) => !c.asistio && !c.excusado).map((c) => c.id)
        : [];

  if (faltan.length === 0) return [];

  return consultar<{ usuario_id: string; idioma: "es" | "en" }>(
    `SELECT u.id AS usuario_id, CASE WHEN u.idioma = 'en' THEN 'en' ELSE 'es' END AS idioma
       FROM estudiante e JOIN usuario u ON u.id = e.usuario_id AND u.activo
      WHERE e.id = ANY($1::uuid[])
        AND NOT EXISTS (SELECT 1 FROM push_recordatorio r WHERE r.clave = $2 || u.id::text)`,
    [faltan, clave(que, mes, "")],
  );
}

/** Los avisa por la campana (y el teléfono), sin correo. La clave impide que a nadie le llegue dos veces. */
export async function recordarRequisito(que: Requisito, mes: string): Promise<number> {
  const personas = await sinRequisito(que, mes);

  return guardarRecordatorios(
    personas.map((p) => ({ clave: clave(que, mes, p.usuario_id), usuario_id: p.usuario_id, ...mensajeDeRequisito(que, mes, p.idioma), tipo: "recordatorio" as const, enlace: "/portal/estudiante/servicio-mensual" })),
  );
}
