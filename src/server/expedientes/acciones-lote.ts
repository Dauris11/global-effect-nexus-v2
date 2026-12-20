"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";

export type EstadoMoverEnLote = {
  estado: "ok" | "no_permitido" | "invalido" | "error";
  /** Cuántos cambiaron de etapa. */
  movidos?: number;
  /** Elegidos que ya no estaban en la etapa de origen (otra persona los movió antes): se dejan como están. */
  omitidos?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un lote razonable: la Academia ronda los cien; quinientos deja margen sin abrir la puerta a cualquier cosa. */
const MAXIMO_LOTE = 500;

/*
 * Solo los dos pasos que se dan por grupos (reunión del 20 dic 2026). Academia → activo NO va en lote: cada becado
 * activo necesita su universidad, carrera, plan y matrícula, y eso se revisa persona por persona. Salir del proceso
 * tampoco: pide un motivo propio de cada quien.
 */
const PASOS = {
  postulado: { origen: "reclutado", motivo: "Aprobado en primer filtro de Administración (en lote)", aviso: "pasaron el primer filtro" },
  academia_liderazgo: { origen: "postulado", motivo: "Validado por Administración; ingresa a Academia de Liderazgo (en lote)", aviso: "pasaron a Academia de Liderazgo" },
} as const;

export type DestinoLote = keyof typeof PASOS;

/**
 * Pasar a muchos de una etapa a la siguiente con un clic (la Academia tiene más de cien estudiantes y el tablero va
 * de uno en uno). Todo en UNA transacción: o pasa el lote entero o no pasa nadie, y quien ya no estaba en la etapa de
 * origen se omite en vez de saltarle una etapa. Guarda lo mismo que el paso individual: quién y cuándo
 * (`filtro_habitudes_*` / `validado_admin_*`), la academia si se eligió, una fila de historial por persona y el aviso
 * a cada profesor de Habitudes, agrupado para no mandarle cien notificaciones.
 *
 * Ni «reclutado» ni «postulado» tienen cuenta del portal (solo `activo` la lleva), así que no hay cuentas que
 * desactivar como en `cambiarSituacionExpediente`; tampoco patrocinio vigente al que avisar, porque se patrocina
 * a becados.
 */
export async function moverEnLoteAction(ids: string[], destino: string, academiaId: string | null = null): Promise<EstadoMoverEnLote> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };
  if (!(destino in PASOS)) return { estado: "invalido" };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAXIMO_LOTE || !ids.every((i) => typeof i === "string" && UUID.test(i))) {
    return { estado: "invalido" };
  }
  if (academiaId !== null && (destino !== "academia_liderazgo" || !UUID.test(academiaId))) return { estado: "invalido" };

  const paso = PASOS[destino as DestinoLote];
  const unicos = [...new Set(ids)];

  if (academiaId && !(await consultarUna<{ id: string }>(`SELECT id FROM academia WHERE id = $1`, [academiaId]))) {
    return { estado: "invalido" };
  }

  let movidos: { id: string; nombre: string; reclutado_por: string | null }[];

  try {
    movidos = await enTransaccion(async (c) => {
      const { rows } = await c.query<{ id: string; nombre: string; reclutado_por: string | null }>(
        `SELECT id::text AS id, nombre, reclutado_por::text AS reclutado_por
           FROM estudiante
          WHERE id = ANY($1::uuid[]) AND estado::text = $2 AND tipo = 'becado'
          ORDER BY id
            FOR UPDATE`,
        [unicos, paso.origen],
      );

      if (rows.length === 0) return rows;
      const elegidos = rows.map((r) => r.id);

      // Las columnas de trazabilidad son las mismas que llenan el primer filtro y la validación individuales.
      if (destino === "postulado") {
        await c.query(
          `UPDATE estudiante SET estado = 'postulado', filtro_habitudes_por = $2, filtro_habitudes_en = now()
            WHERE id = ANY($1::uuid[])`,
          [elegidos, usuario.id],
        );
      } else {
        await c.query(
          `UPDATE estudiante
              SET estado = 'academia_liderazgo', validado_admin_por = $2, validado_admin_en = now(),
                  academia_id = coalesce($3::uuid, academia_id)
            WHERE id = ANY($1::uuid[])`,
          [elegidos, usuario.id, academiaId],
        );
      }

      await c.query(
        `INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
         SELECT x, $2::estado_estudiante, $3::estado_estudiante, $4, $5, $6::date FROM unnest($1::uuid[]) AS x`,
        [elegidos, paso.origen, destino, usuario.id, paso.motivo, claveDia()],
      );

      return rows;
    });
  } catch (err) {
    console.error("[expedientes] el paso en lote falló:", err);

    return { estado: "error" };
  }

  try {
    // Un aviso por profesor con sus nombres, no uno por estudiante.
    const porReclutador = new Map<string, string[]>();

    for (const m of movidos) {
      if (m.reclutado_por && m.reclutado_por !== usuario.id) {
        porReclutador.set(m.reclutado_por, [...(porReclutador.get(m.reclutado_por) ?? []), m.nombre]);
      }
    }
    for (const [reclutador, nombres] of porReclutador) {
      await notificarUsuario({
        usuarioId: reclutador,
        titulo: `${nombres.length} de tus reclutados ${paso.aviso}`,
        mensaje: nombres.slice(0, 10).join(", ") + (nombres.length > 10 ? ` y ${nombres.length - 10} más` : ""),
        tipo: "aviso",
        enlace: "/habitudes/visitas/reclutamiento",
      });
    }

    for (const m of movidos) {
      await registrar({
        usuarioId: usuario.id,
        accion: destino === "postulado" ? "habitudes.filtro_aprobado" : "expediente.validado_academia",
        entidad: "estudiante",
        entidadId: m.id,
        datos: { nombre: m.nombre, enLote: true, academiaId },
      });
    }
  } catch (err) {
    // Las etapas ya cambiaron: un aviso o una bitácora que falla no las deshace.
    console.error("[expedientes] aviso o bitácora del lote falló:", err);
  }

  revalidatePath("/[locale]/estudiantes/reclutamiento", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  revalidatePath("/[locale]/habitudes/visitas/reclutamiento", "page");

  return { estado: "ok", movidos: movidos.length, omitidos: unicos.length - movidos.length };
}
