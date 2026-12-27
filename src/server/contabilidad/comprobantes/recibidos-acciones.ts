"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";

import { requerirPermiso } from "@/lib/auth";
import { enTransaccionComo, type ContextoTransaccion } from "@/lib/db";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { contextoDe } from "@/server/contabilidad/sesion";

const ACCION_DE_REVISION = { validado: "aprobar", observado: "editar", rechazado: "anular" } as const;

/**
 * El antes y el después de la revisión, en la bitácora contable. Esta tabla no tiene disparador porque la llena el chat,
 * sin sesión contable; la revisión sí es contable y se anota a mano, en la misma transacción.
 */
async function registrarRevision(
  cliente: PoolClient,
  contexto: ContextoTransaccion,
  id: string,
  antes: Record<string, unknown>,
  accion: string,
): Promise<void> {
  // `hash` lo pone el disparador que encadena la bitácora.
  await cliente.query(
    `INSERT INTO contabilidad.bitacora
       (usuario_id, usuario_nombre, usuario_email, usuario_rol, ip, agente, sesion_id,
        accion, tabla, registro_id, antes, despues, campos_cambiados, hash)
     SELECT u.id, u.nombre, u.email::text, r.nombre, $2, $3, $4,
            $5, 'comprobante_recibido', cr.id, $7::jsonb, to_jsonb(cr),
            (SELECT array_agg(d.key ORDER BY d.key) FROM jsonb_each(to_jsonb(cr)) d
              WHERE d.value IS DISTINCT FROM $7::jsonb -> d.key), ''
       FROM public.usuario u
       JOIN public.rol r ON r.id = u.rol_id
       JOIN contabilidad.comprobante_recibido cr ON cr.id = $6::uuid
      WHERE u.id = $1::uuid`,
    [
      contexto.usuarioId,
      contexto.ip ?? null,
      contexto.agente ?? null,
      contexto.sesionId ?? null,
      accion,
      id,
      JSON.stringify(antes),
    ],
  );
}

/**
 * Valida, clasifica y actualiza un comprobante recibido.
 */
export async function validarComprobanteRecibido(datos: {
  id: string;
  estado: "validado" | "observado" | "rechazado";
  proveedorNombre?: string;
  proveedorRnc?: string;
  ncf?: string;
  tipoNcf?: string;
  monto?: number;
  itbis?: number;
  centroCostoId?: string;
  fondoId?: string;
  proyectoId?: string;
  cajaId?: string;
  observaciones?: string;
}): Promise<{ ok: boolean; error?: string }> {
  // Validar o rechazar un comprobante es contabilizar: exige el permiso, no solo sesión.
  // Sin esto, cualquier cuenta —un estudiante incluido— podía cambiar montos y NCF.
  const usuario = await requerirPermiso("contabilidad.registrar");

  const contexto = await contextoDe(usuario);

  return enTransaccionComo(contexto, async (cliente) => {
    const { rows: compRows } = await cliente.query(
      `SELECT cr.id, cr.remitente_id, cr.mensaje_id, cr.concepto, cr.estado, to_jsonb(cr) AS fila
         FROM contabilidad.comprobante_recibido cr
        WHERE cr.id = $1
        FOR UPDATE`,
      [datos.id],
    );

    if (compRows.length === 0) {
      return { ok: false, error: "Comprobante no encontrado" };
    }
    const comp = compRows[0];

    // Validado, contabilizado o rechazado ya es una decisión tomada: no se reescribe por detrás.
    if (comp.estado !== "recibido" && comp.estado !== "observado") {
      return { ok: false, error: "Este comprobante ya fue revisado" };
    }

    // Actualizar datos del comprobante recibido
    await cliente.query(
      `UPDATE contabilidad.comprobante_recibido
          SET estado = $1,
              proveedor_nombre = coalesce($2, proveedor_nombre),
              proveedor_rnc = coalesce($3, proveedor_rnc),
              ncf = coalesce($4, ncf),
              tipo_ncf = coalesce($5, tipo_ncf),
              monto = coalesce($6, monto),
              itbis = coalesce($7, itbis),
              centro_costo_id = coalesce($8, centro_costo_id),
              fondo_id = coalesce($9, fondo_id),
              proyecto_id = coalesce($10, proyecto_id),
              caja_id = coalesce($11, caja_id),
              observaciones = coalesce($12, observaciones),
              revisado_por = $13,
              revisado_en = now(),
              updated_at = now()
        WHERE id = $14`,
      [
        datos.estado,
        datos.proveedorNombre ?? null,
        datos.proveedorRnc ?? null,
        datos.ncf ?? null,
        datos.tipoNcf ?? null,
        datos.monto ?? null,
        datos.itbis ?? null,
        datos.centroCostoId ?? null,
        datos.fondoId ?? null,
        datos.proyectoId ?? null,
        datos.cajaId ?? null,
        datos.observaciones ?? null,
        usuario.id,
        datos.id,
      ],
    );
    await registrarRevision(cliente, contexto, datos.id, comp.fila, ACCION_DE_REVISION[datos.estado]);

    // Si tiene un mensaje de chat vinculado, responder o actualizar el estado en el hilo
    if (comp.mensaje_id) {
      const estadoEtiqueta = {
        validado: "✅ Comprobante validado por Contabilidad",
        observado: `⚠️ Observación en comprobante: ${datos.observaciones || "Requiere revisión"}`,
        rechazado: `❌ Comprobante rechazado: ${datos.observaciones || "No admitido"}`,
      }[datos.estado];

      // Insertar mensaje del sistema en el canal
      const { rows: canalRows } = await cliente.query(
        `SELECT canal_id FROM public.chat_mensaje WHERE id = $1`,
        [comp.mensaje_id],
      );

      if (canalRows.length > 0) {
        await cliente.query(
          `INSERT INTO public.chat_mensaje (
             canal_id, remitente_id, contenido, tipo, datos_extra
           ) VALUES ($1, $2, $3, 'sistema', $4)`,
          [
            canalRows[0].canal_id,
            usuario.id,
            estadoEtiqueta,
            JSON.stringify({
              comprobante_recibido_id: datos.id,
              nuevo_estado: datos.estado,
            }),
          ],
        );
      }
    }

    // Notificar al empleado que envió el comprobante
    await notificarUsuario({
      usuarioId: comp.remitente_id,
      titulo: `Actualización de comprobante (${datos.estado})`,
      mensaje: `Tu comprobante de "${comp.concepto}" fue marcado como ${datos.estado}.`,
      tipo: datos.estado === "validado" ? "info" : "alerta",
      enlace: `/chat`,
    });

    revalidatePath("/contabilidad/comprobantes-recibidos");
    revalidatePath("/chat");
    return { ok: true };
  });
}
