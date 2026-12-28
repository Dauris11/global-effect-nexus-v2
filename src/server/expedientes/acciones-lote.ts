"use server";

import { revalidatePath } from "next/cache";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cambiarSituacion } from "@/server/expedientes/situacion";
import { notificarUsuario } from "@/server/compartidos/notificaciones";

export type EstadoMoverEnLote = {
  estado: "ok" | "no_permitido" | "invalido" | "motivo_requerido" | "error";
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

  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  revalidatePath("/[locale]/habitudes/visitas/reclutamiento", "page");

  return { estado: "ok", movidos: movidos.length, omitidos: unicos.length - movidos.length };
}

/** Devolver a la etapa anterior: la de reclutamiento de la que venían. Más atrás o desde becado, uno por uno en su expediente. */
const VUELTAS = { reclutado: "postulado", postulado: "academia_liderazgo" } as const;

/**
 * Devolver a varios a la etapa anterior, con un motivo para todos (28 dic 2026). Uno por uno dentro de la transacción, no en una
 * sola sentencia: quien estaba en la Academia puede tener cuenta, y se le corta como en cualquier otro cambio.
 */
export async function volverEnLoteAction(ids: string[], destino: string, motivo: string): Promise<EstadoMoverEnLote> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "expedientes.escribir")) return { estado: "no_permitido" };
  if (destino !== "reclutado" && destino !== "postulado") return { estado: "invalido" };
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAXIMO_LOTE || !ids.every((i) => typeof i === "string" && UUID.test(i))) return { estado: "invalido" };
  const texto = String(motivo ?? "").trim().slice(0, 500);

  if (!texto) return { estado: "motivo_requerido" };
  const unicos = [...new Set(ids)];
  let movidos: { id: string; nombre: string; reclutado_por: string | null }[];

  try {
    movidos = await enTransaccion(async (c) => {
      const { rows } = await c.query<{ id: string; nombre: string; reclutado_por: string | null }>(
        `SELECT id::text AS id, nombre, reclutado_por::text AS reclutado_por FROM estudiante
          WHERE id = ANY($1::uuid[]) AND estado::text = $2 AND tipo = 'becado' ORDER BY id FOR UPDATE`,
        [unicos, VUELTAS[destino]],
      );

      for (const r of rows) await cambiarSituacion(c, { estudianteId: r.id, nuevo: destino, porId: usuario.id, motivo: texto, fecha: claveDia() });

      return rows;
    });
  } catch (err) {
    console.error("[expedientes] devolver en lote falló:", err);

    return { estado: "error" };
  }

  try {
    const porReclutador = Map.groupBy(movidos.filter((m) => m.reclutado_por && m.reclutado_por !== usuario.id), (m) => m.reclutado_por!);

    for (const [reclutador, suyos] of porReclutador) {
      await notificarUsuario({
        usuarioId: reclutador,
        titulo: suyos.length === 1 ? "Uno de tus reclutados volvió a la etapa anterior" : `${suyos.length} de tus reclutados volvieron a la etapa anterior`,
        mensaje: `${texto} · ${suyos.slice(0, 10).map((s) => s.nombre).join(", ")}`,
        tipo: "aviso",
        enlace: "/habitudes/visitas/reclutamiento",
      });
    }
    for (const m of movidos) {
      await registrar({ usuarioId: usuario.id, accion: "expediente.situacion_cambiada", entidad: "estudiante", entidadId: m.id, datos: { nuevo: destino, enLote: true } });
    }
  } catch (err) {
    console.error("[expedientes] aviso o bitácora del lote falló:", err);
  }

  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  revalidatePath("/[locale]/habitudes/visitas/reclutamiento", "page");

  return { estado: "ok", movidos: movidos.length, omitidos: unicos.length - movidos.length };
}
