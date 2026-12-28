"use server";

import { revalidatePath } from "next/cache";

import { requerirUsuario } from "@/lib/auth";
import { consultarUna } from "@/lib/db";
import { esVolverAtras, pideMotivo } from "@/lib/expedientes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { cambiarSituacionExpediente } from "@/server/expedientes/acciones";
import { ESTADOS_EMBUDO } from "@/server/expedientes/embudo";

export type EstadoMoverEmbudo = {
  estado: "ok" | "no_permitido" | "invalido" | "motivo_requerido" | "faltan_datos_universidad" | "no_encontrado" | "error";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TITULO: Record<string, (n: string) => string> = {
  postulado: (n) => `${n} pasó el primer filtro`,
  academia_liderazgo: (n) => `${n} pasó a Academia de Liderazgo`,
  activo: (n) => `${n} ya es becado activo`,
  retirado: (n) => `${n} salió del proceso`,
  reclutado: (n) => `${n} volvió a reclutado`,
};

/**
 * Mover a alguien en el tablero del reclutamiento (dic 2026). La Fundación evalúa los requisitos EN PERSONA
 * (entrevista, Academia): el sistema solo registra el resultado, pasando de una columna a otra. Por eso un solo
 * camino para todo movimiento, el de `cambiarSituacionExpediente` (historial de etapas, cuenta del portal, aviso a
 * patrocinadores, bitácora), con sus dos reglas: salir del proceso pide motivo y pasar a activo pide universidad,
 * carrera, plan y matrícula. Aquí se añade lo propio del reclutamiento: quién aprobó cada filtro y el aviso al
 * profesor de Habitudes que lo reclutó.
 */
export async function moverEnEmbudoAction(id: string, destino: string, motivo = ""): Promise<EstadoMoverEmbudo> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };
  if (!UUID.test(id) || !(ESTADOS_EMBUDO as readonly string[]).includes(destino)) return { estado: "invalido" };

  const texto = String(motivo ?? "").trim().slice(0, 500);

  const antes = await consultarUna<{ estado: string; nombre: string; reclutado_por: string | null }>(
    `SELECT estado::text AS estado, nombre, reclutado_por::text AS reclutado_por FROM estudiante WHERE id = $1`,
    [id],
  );

  if (!antes) return { estado: "no_encontrado" };
  if (!(ESTADOS_EMBUDO as readonly string[]).includes(antes.estado) || antes.estado === destino) return { estado: "invalido" };
  if (pideMotivo(antes.estado, destino) && !texto) return { estado: "motivo_requerido" };

  const datos = new FormData();

  datos.set("estudiante", id);
  datos.set("nuevo_estado", destino);
  datos.set("motivo", texto);
  const r = await cambiarSituacionExpediente({ estado: "inicial" }, datos);

  if (r.estado !== "ok") return { estado: r.estado === "inicial" ? "error" : r.estado };

  try {
    // Quién dio cada paso, en las mismas columnas que llenan el primer filtro y la validación del expediente.
    if (destino === "postulado" && antes.estado === "reclutado") {
      await consultarUna(`UPDATE estudiante SET filtro_habitudes_por = $2, filtro_habitudes_en = now() WHERE id = $1 RETURNING id`, [id, usuario.id]);
    }
    if (destino === "academia_liderazgo" && !esVolverAtras(antes.estado, destino)) {
      await consultarUna(`UPDATE estudiante SET validado_admin_por = $2, validado_admin_en = now() WHERE id = $1 RETURNING id`, [id, usuario.id]);
    }
    if (antes.reclutado_por && antes.reclutado_por !== usuario.id) {
      await notificarUsuario({
        usuarioId: antes.reclutado_por,
        titulo: esVolverAtras(antes.estado, destino) ? `${antes.nombre} volvió a una etapa anterior` : TITULO[destino](antes.nombre),
        mensaje: texto || `${usuario.nombre} lo movió en el tablero del reclutamiento.`,
        tipo: destino === "retirado" ? "alerta" : "aviso",
        enlace: `/habitudes/visitas/reclutamiento/${id}`,
      });
    }
  } catch (error) {
    // El cambio de etapa ya quedó; un aviso que falla no lo deshace.
    console.error("[embudo] aviso o trazabilidad falló:", error);
  }

  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  revalidatePath("/[locale]/habitudes/visitas/reclutamiento", "page");

  return { estado: "ok" };
}
