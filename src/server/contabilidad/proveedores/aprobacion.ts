import type { PoolClient } from "pg";

import { otrosConPermiso } from "@/server/contabilidad/sesion";

/** Lo que cambia qué se paga, a quién o contra qué. Aprobar o enlazar la factura no cuenta como haberla escrito. */
const CAMPOS_DE_LA_FACTURA = [
  "proveedor_id", "fecha_emision", "fecha_vencimiento", "moneda", "tasa", "subtotal", "itbis",
  "retencion_isr", "retencion_itbis", "tipo_retencion_isr", "tipo_retencion_itbis", "concepto",
  "cuenta_gasto_id", "categoria_id", "fondo_id", "proyecto_id", "solicitante_id", "programa_codigo",
  "estudiante_id", "pilar_costo",
];

export type RevisionDeFactura = { puede: false } | { puede: true; motivo?: string };

/**
 * «Quien registra no aprueba» (§2.2) para una factura. Registrar es crearla o cambiarle los datos: quién lo hizo sale de
 * la bitácora, que es inmutable. Completar un NCF que faltaba no cuenta: es el segundo paso normal de una compra pedida.
 *
 * Si todas las personas que pueden aprobar tocaron la factura, la aprueba cualquiera menos quien hizo el último cambio,
 * para que no quede bloqueada y aun así la vean dos personas. Con una sola cuenta que apruebe, se permite y queda dicho.
 *
 * Una compra pedida y APROBADA por otra persona en Solicitudes ya trae esa segunda mirada. «Aceptada» no sirve de prueba:
 * ese estado lo pone el propio registro de la factura. Y solo vale para lo que esa persona vio: la misma moneda, el mismo
 * proveedor (si la solicitud lo decía) y un total que no pase del monto aprobado. Sin monto no hay nada que comparar.
 *
 * Va dentro de la transacción que aprueba y bloquea la fila: nadie la cambia entre la revisión y el asiento.
 */
export async function revisarAprobacionDeFactura(
  cliente: PoolClient,
  facturaId: string,
  usuarioId: string,
): Promise<RevisionDeFactura> {
  const { rows: [factura] } = await cliente.query<{ creado_por: string; solicitud_id: string | null }>(
    `SELECT creado_por, solicitud_id FROM contabilidad.factura_proveedor WHERE id = $1 FOR UPDATE`,
    [facturaId],
  );
  if (!factura) return { puede: true };

  const { rows: cambios } = await cliente.query<{ usuario_id: string }>(
    `SELECT usuario_id
       FROM contabilidad.bitacora
      WHERE tabla = 'factura_proveedor' AND registro_id = $1 AND usuario_id IS NOT NULL
        AND (campos_cambiados && $2::text[]
             OR ('ncf' = ANY(campos_cambiados) AND antes->>'ncf' IS NOT NULL))
      ORDER BY orden DESC`,
    [facturaId, CAMPOS_DE_LA_FACTURA],
  );
  const autores = [...new Set([...cambios.map((c) => c.usuario_id), factura.creado_por])];
  if (!autores.includes(usuarioId)) return { puede: true };

  if (factura.solicitud_id) {
    const { rows } = await cliente.query(
      `SELECT 1
         FROM public.solicitud s
         JOIN public.solicitud_paso p ON p.solicitud_id = s.id
         JOIN contabilidad.factura_proveedor f ON f.id = $3
         JOIN contabilidad.proveedor pr ON pr.id = f.proveedor_id
        WHERE s.id = $1
          AND f.moneda = s.moneda
          AND f.subtotal + f.itbis <= s.monto
          AND (s.proveedor_id IS NULL OR s.proveedor_id = f.proveedor_id)
          AND (s.proveedor_rnc IS NULL OR s.proveedor_rnc = pr.identificacion)
          AND s.solicitante_id IS DISTINCT FROM $2::uuid
          AND p.estado_nuevo = 'aprobada'
          AND p.usuario_id <> $2::uuid
        LIMIT 1`,
      [factura.solicitud_id, usuarioId, facturaId],
    );
    if (rows.length > 0) return { puede: true, motivo: "Aprobada por quien la registró: la compra la aprobó otra persona en Solicitudes." };
  }

  if ((await otrosConPermiso(usuarioId, "contabilidad.aprobar", autores)) > 0) return { puede: false };
  if ((await otrosConPermiso(usuarioId, "contabilidad.aprobar")) === 0) {
    return { puede: true, motivo: "Aprobada por quien la registró: es la única cuenta con contabilidad.aprobar." };
  }
  if (autores[0] === usuarioId) return { puede: false };
  return { puede: true, motivo: "Aprobada por quien la registró: el último cambio lo hizo otra persona." };
}
