import { consultar } from "@/lib/db";
import { guardarRecordatorios } from "@/server/push/recordatorios";

/** Pedirle el récord a cada becado de una universidad que no tiene notas del cuatrimestre que cerró. */
const clave = (periodo: string, usuarioId: string) => `elly:notas:${periodo}:${usuarioId}`;

export function mensajeDeNotas(periodo: string, idioma: "es" | "en"): { titulo: string; mensaje: string } {
  return idioma === "en"
    ? { titulo: "Send us your grades", mensaje: `We are missing your ${periodo} grades. Send your transcript to Administration as soon as you have it.` }
    : { titulo: "Envíanos tus notas", mensaje: `Nos faltan tus notas de ${periodo}. Envía tu récord a Administración en cuanto lo tengas.` };
}

export async function sinNotasDe(universidadId: string, periodo: string): Promise<{ usuario_id: string; idioma: "es" | "en" }[]> {
  return consultar<{ usuario_id: string; idioma: "es" | "en" }>(
    `SELECT u.id AS usuario_id, CASE WHEN u.idioma = 'en' THEN 'en' ELSE 'es' END AS idioma
       FROM estudiante e JOIN usuario u ON u.id = e.usuario_id AND u.activo
      WHERE e.universidad_id = $1 AND e.estado = 'activo' AND e.tipo = 'becado'
        AND NOT EXISTS (SELECT 1 FROM historial_calificacion h WHERE h.estudiante_id = e.id AND h.cuatrimestre = $2)
        AND NOT EXISTS (SELECT 1 FROM push_recordatorio r WHERE r.clave = $3 || u.id::text)`,
    [universidadId, periodo, clave(periodo, "")],
  );
}

export async function pedirNotas(universidadId: string, periodo: string): Promise<number> {
  const personas = await sinNotasDe(universidadId, periodo);

  return guardarRecordatorios(
    personas.map((p) => ({ clave: clave(periodo, p.usuario_id), usuario_id: p.usuario_id, ...mensajeDeNotas(periodo, p.idioma), tipo: "recordatorio" as const, enlace: "/portal/estudiante/calificaciones" })),
  );
}
