import { getTranslations } from "next-intl/server";

import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import type { ExcusaMensual, TipoExcusa } from "@/lib/servicio-mensual";
import { CONVOCADO } from "@/server/bienestar/reunion-mensual";

const SELECCION = `
  SELECT x.id, x.estudiante_id, e.nombre AS estudiante, x.mes, x.tipo, x.motivo, x.estado, x.respuesta, x.creada_en::text AS creada_en
    FROM excusa_mensual x JOIN estudiante e ON e.id = x.estudiante_id`;

/** Las de un mes para quien las decide: las pendientes primero. El motivo es personal: solo `operaciones.escribir`. */
export async function excusasDelMes(mes: string): Promise<ExcusaMensual[]> {
  return consultar<ExcusaMensual>(`${SELECCION} WHERE x.mes = $1 AND x.estado <> 'rechazada' ORDER BY (x.estado = 'pendiente') DESC, x.creada_en`, [mes]);
}

export async function excusasDelEstudiante(estudianteId: string | null, limite = 12): Promise<ExcusaMensual[]> {
  if (!estudianteId) return [];

  return consultar<ExcusaMensual>(`${SELECCION} WHERE x.estudiante_id = $1 ORDER BY x.creada_en DESC LIMIT $2`, [estudianteId, limite]);
}

/** `null`: no le toca (la reunión incluye a quien cursa la Academia) o ya tiene una viva para ese requisito y mes. */
export async function crearExcusa(d: { estudianteId: string; mes: string; tipo: TipoExcusa; motivo: string; autorId: string; aprobada: boolean }): Promise<string | null> {
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO excusa_mensual (estudiante_id, mes, tipo, motivo, creada_por, estado, decidida_por, decidida_en)
     SELECT id, $2, $3, $4, $5, CASE WHEN $6 THEN 'aprobada' ELSE 'pendiente' END, CASE WHEN $6 THEN $5::uuid END, CASE WHEN $6 THEN now() END
       FROM estudiante e WHERE e.id = $1 AND ${CONVOCADO} AND ($3::text = 'reunion' OR e.estado = 'activo')
     ON CONFLICT (estudiante_id, mes, tipo) WHERE estado <> 'rechazada'
     -- Si administración la registra y el estudiante ya la había pedido, queda aprobada esa misma.
     DO UPDATE SET estado = 'aprobada', decidida_por = $5::uuid, decidida_en = now() WHERE $6 AND excusa_mensual.estado = 'pendiente'
     RETURNING id`,
    [d.estudianteId, d.mes, d.tipo, d.motivo, d.autorId, d.aprobada],
  );

  return fila?.id ?? null;
}

type Textos = (idioma: "es" | "en", decision: "aprobada" | "rechazada", tipo: TipoExcusa, mes: string, respuesta: string | null) => Promise<{ titulo: string; mensaje: string }>;

const textosDeExcusa: Textos = async (idioma, decision, tipo, mes, respuesta) => {
  const t = await getTranslations({ locale: idioma, namespace: "servicioMensual.excusa" });

  return { titulo: t(`aviso.${decision}`), mensaje: [t("aviso.mensaje", { tipo: t(`tipo.${tipo}`), mes }), respuesta].filter(Boolean).join(" ") };
};

/** Aprobar, rechazar o quitar una ya aprobada. Avisa al estudiante en la misma transacción. */
export async function decidirExcusa(d: { id: string; decision: "aprobada" | "rechazada"; respuesta: string | null; autorId: string }, textos: Textos = textosDeExcusa): Promise<{ estudiante_id: string; mes: string } | null> {
  return enTransaccion(async (cliente) => {
    const { rows } = await cliente.query<{ estudiante_id: string; mes: string; tipo: TipoExcusa; usuario_id: string | null; idioma: string | null }>(
      `WITH x AS (
         UPDATE excusa_mensual SET estado = $2, respuesta = $3, decidida_por = $4, decidida_en = now()
          WHERE id = $1 AND estado <> 'rechazada' AND estado <> $2 RETURNING estudiante_id, mes, tipo)
       SELECT x.*, u.id AS usuario_id, u.idioma FROM x JOIN estudiante e ON e.id = x.estudiante_id LEFT JOIN usuario u ON u.id = e.usuario_id AND u.activo`,
      [d.id, d.decision, d.respuesta, d.autorId],
    );
    const fila = rows[0];

    if (!fila) return null;
    if (fila.usuario_id) {
      const { titulo, mensaje } = await textos(fila.idioma === "en" ? "en" : "es", d.decision, fila.tipo, fila.mes, d.respuesta);
      await cliente.query(`INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $3, 'servicio', '/portal/estudiante/servicio-mensual')`, [fila.usuario_id, titulo, mensaje]);
    }

    return { estudiante_id: fila.estudiante_id, mes: fila.mes };
  });
}
