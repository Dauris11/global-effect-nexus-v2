"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultar, enTransaccion } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { guardarReclutadoEnBase, type EstadoReclutamiento } from "@/server/habitudes/reclutamiento-nucleo";

export type { EstadoReclutamiento };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RUTA = "/habitudes/visitas/reclutamiento";

function revalidarReclutamiento(id?: string) {
  revalidatePath(`/[locale]${RUTA}`, "page");
  if (id) revalidatePath(`/[locale]${RUTA}/${id}`, "page");
  revalidatePath("/[locale]/habitudes/liceos", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  if (id) revalidatePath(`/[locale]/estudiantes/expedientes/${id}`, "page");
}

/**
 * El profesor de Habitudes registra o completa, desde el formulario guiado, la ficha que
 * recolectó en su visita: es el futuro expediente. Queda en `reclutado` para el primer filtro
 * del Director de Habitudes. La validación y la escritura viven en `reclutamiento-nucleo.ts`;
 * aquí van la sesión, el aviso al director, la auditoría y la caché.
 */
export async function guardarReclutadoHabitudesAction(
  _prev: EstadoReclutamiento,
  datos: FormData,
): Promise<EstadoReclutamiento> {
  const usuario = await requerirPermiso("expedientes.postular");
  const ctx = { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") };
  let r: Awaited<ReturnType<typeof guardarReclutadoEnBase>>;

  try {
    r = await guardarReclutadoEnBase(ctx, datos);
  } catch (err) {
    console.error("[habitudes] Error al guardar candidato reclutado:", err);
    return { estado: "error" };
  }
  if (r.estado !== "ok" || !r.id) return { estado: r.estado, faltan: r.faltan };

  try {
    if (r.esNuevo) {
      const directores = await consultar<{ id: string }>(
        `SELECT u.id
           FROM public.usuario u
           JOIN public.rol r ON r.id = u.rol_id
          WHERE u.activo AND r.nombre = 'dir_habitudes' AND u.id <> $1`,
        [usuario.id],
      );

      for (const d of directores) {
        await notificarUsuario({
          usuarioId: d.id,
          titulo: `Nuevo reclutado para primer filtro: ${r.nombre}`,
          mensaje: `${usuario.nombre} recolectó su ficha de vida, familia y economía.`,
          tipo: "solicitud",
          enlace: `${RUTA}/${r.id}`,
        });
      }
    }

    await registrar({
      usuarioId: usuario.id,
      accion: r.esNuevo ? "habitudes.candidato_reclutado" : "habitudes.candidato_actualizado",
      entidad: "estudiante",
      entidadId: r.id,
      datos: { nombre: r.nombre, visitaId: String(datos.get("visita_id") ?? "") || null },
    });
  } catch (err) {
    // La ficha ya quedó guardada: un aviso que falla no debe hacer creer que se perdió.
    console.error("[habitudes] Aviso o auditoría del reclutado falló:", err);
  }

  revalidarReclutamiento(r.id);

  return { estado: "ok", id: r.id };
}

/**
 * Primer filtro del Director de Habitudes (`habitudes.supervisar`):
 * - `aprobar`: pasa de `reclutado` a `postulado` y notifica a Administración.
 * - `rechazar`: pasa de `reclutado` a `retirado` con motivo obligatorio y notifica
 *   al profesor reclutador.
 */
export async function filtrarCandidatoHabitudesAction(
  _prev: EstadoReclutamiento,
  datos: FormData,
): Promise<EstadoReclutamiento> {
  const usuario = await requerirPermiso("habitudes.supervisar");
  const id = String(datos.get("estudiante_id") ?? "").trim();
  const decision = String(datos.get("decision") ?? "").trim();
  const motivo = String(datos.get("motivo") ?? "").trim().slice(0, 500);

  if (!UUID.test(id) || (decision !== "aprobar" && decision !== "rechazar")) {
    return { estado: "invalido" };
  }
  if (decision === "rechazar" && !motivo) return { estado: "motivo_requerido" };

  const nuevoEstado = decision === "aprobar" ? "postulado" : "retirado";

  try {
    const meta = await enTransaccion(async (c) => {
      const fila = await c.query<{ nombre: string; estado: string; reclutado_por: string | null }>(
        `SELECT nombre, estado::text AS estado, reclutado_por::text AS reclutado_por
           FROM public.estudiante WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const actual = fila.rows[0];

      if (!actual) return "no_encontrado" as const;
      if (actual.estado !== "reclutado") return "invalido" as const;

      await c.query(
        `UPDATE public.estudiante
            SET estado = $2::estado_estudiante,
                filtro_habitudes_por = $3,
                filtro_habitudes_en = now()
          WHERE id = $1`,
        [id, nuevoEstado, usuario.id],
      );

      await c.query(
        `INSERT INTO public.estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
         VALUES ($1, 'reclutado'::estado_estudiante, $2::estado_estudiante, $3, $4, $5::date)`,
        [id, nuevoEstado, usuario.id, motivo || "Aprobado en primer filtro de Habitudes", claveDia()],
      );

      return actual;
    });

    if (meta === "no_encontrado" || meta === "invalido") return { estado: meta };

    if (decision === "aprobar") {
      const admins = await consultar<{ id: string }>(
        `SELECT u.id FROM public.usuario u JOIN public.rol r ON r.id = u.rol_id
          WHERE u.activo AND r.nombre IN ('admin', 'owner')`,
      );

      for (const a of admins) {
        await notificarUsuario({
          usuarioId: a.id,
          titulo: `Postulado listo para validación: ${meta.nombre}`,
          mensaje: `${usuario.nombre} aprobó el primer filtro de Habitudes.`,
          tipo: "solicitud",
          enlace: `/estudiantes/expedientes/${id}`,
        });
      }
    } else if (meta.reclutado_por) {
      await notificarUsuario({
        usuarioId: meta.reclutado_por,
        titulo: `Candidato devuelto en primer filtro: ${meta.nombre}`,
        mensaje: motivo,
        tipo: "alerta",
        enlace: `${RUTA}/${id}`,
      });
    }

    await registrar({
      usuarioId: usuario.id,
      accion: decision === "aprobar" ? "habitudes.filtro_aprobado" : "habitudes.filtro_rechazado",
      entidad: "estudiante",
      entidadId: id,
      datos: { nombre: meta.nombre, motivo: motivo || null },
    });
  } catch (err) {
    console.error("[habitudes] Error al filtrar candidato:", err);
    return { estado: "error" };
  }

  revalidarReclutamiento(id);

  return { estado: "ok", id };
}
