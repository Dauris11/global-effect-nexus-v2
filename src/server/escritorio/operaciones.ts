import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

import type { UsuarioSesion } from "@/lib/auth";
import { redondear } from "@/lib/contabilidad/cajas";
import { esUuid } from "@/lib/contabilidad/formato";
import { enTransaccionComo, type ContextoTransaccion } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";
import { claveDeErrorCaja, registrarEgresoEn, registrarGastoEn, registrarIngresoEn } from "@/server/contabilidad/cajas/registro";
import { errorDeFactura, insertarFactura, prepararFactura, type FacturaLista } from "@/server/contabilidad/proveedores/factura-borrador";

/**
 * Sube a la base lo que se registró en la app de Windows. Cada operación va en su transacción junto con su fila de
 * `sync_operacion`: o quedan las dos o ninguna, así que reintentar nunca duplica dinero.
 */

export const TIPOS_OPERACION = ["caja_ingreso", "caja_egreso", "caja_chica_gasto", "factura_borrador"] as const;
export type TipoOperacion = (typeof TIPOS_OPERACION)[number];

export type Resultado = { id: string; numero: number; comprobante?: string | null };
export type RespuestaOperacion =
  /** `distinta`: ya había subido con otros datos; la corrección no se aplicó. */
  | { id: string; estado: "aplicada"; resultado: Resultado; distinta?: true }
  /** La regla no lo permite: la persona tiene que corregirla. */
  | { id: string; estado: "rechazada"; error: string }
  /** Falló algo pasajero: la app lo vuelve a intentar sola. */
  | { id: string; estado: "reintentar" };

const cadena = (v: unknown, maximo = 200) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, maximo) : "");

const desgloseDe = (v: unknown) =>
  Array.isArray(v) ? v.slice(0, 30).map((d) => ({ denominacion: Number(d?.denominacion), cantidad: Math.trunc(Number(d?.cantidad)) })) : [];

/** Solo estos campos llegan a la factura: ni aprobar, ni solicitud, ni estudiante se aceptan desde la PC. */
const CAMPOS_FACTURA = ["proveedor", "ncf", "fecha_emision", "fecha_vencimiento", "moneda", "tasa", "subtotal", "itbis", "exento_itbis", "tipo_retencion_isr", "tipo_retencion_itbis", "cuenta_gasto_id", "concepto"] as const;

async function movimiento(cliente: PoolClient, id: string): Promise<Resultado> {
  const { rows } = await cliente.query<Resultado>(
    `SELECT id, numero::int AS numero, comprobante_numero AS comprobante FROM contabilidad.caja_movimiento WHERE id = $1`,
    [id],
  );
  return rows[0];
}

export async function aplicarOperacion(usuario: UsuarioSesion, contexto: ContextoTransaccion, dispositivoId: string, cruda: unknown): Promise<RespuestaOperacion> {
  const op = (cruda ?? {}) as { id?: unknown; tipo?: unknown; registradaEn?: unknown; datos?: unknown };
  const id = cadena(op.id, 40);
  const tipo = op.tipo as TipoOperacion;
  const d = (op.datos && typeof op.datos === "object" ? op.datos : {}) as Record<string, unknown>;
  const registrada = new Date(cadena(op.registradaEn, 40));

  if (!esUuid(id) || !TIPOS_OPERACION.includes(tipo) || Number.isNaN(registrada.getTime())) return { id, estado: "rechazada", error: "datos_invalidos" };
  if (!usuarioTienePermiso(usuario, "contabilidad.registrar")) return { id, estado: "rechazada", error: "no_permitido" };

  const huella = createHash("sha256").update(JSON.stringify([tipo, Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1))])).digest("hex");
  let factura: FacturaLista | null = null;

  try {
    if (tipo === "factura_borrador") {
      const formulario = new FormData();
      for (const campo of CAMPOS_FACTURA) formulario.set(campo, cadena(d[campo]));
      const lista = await prepararFactura(formulario);
      if (lista.estado === "ok") factura = lista;
      // Aunque ya no sea válida, puede haber subido antes: se mira primero si existe.
      else return (await yaSubida(usuario, contexto, id, huella)) ?? { id, estado: "rechazada", error: lista.estado };
    }

    return await enTransaccionComo(contexto, async (cliente): Promise<RespuestaOperacion> => {
      // Dos envíos simultáneos de la misma operación: el segundo espera aquí a que el primero termine.
      const { rowCount } = await cliente.query(
        `INSERT INTO sync_operacion (id, usuario_id, dispositivo_id, tipo, huella, registrada_en) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [id, usuario.id, dispositivoId, tipo, huella, registrada],
      );
      if (!rowCount) return (await buscarSubida(cliente, usuario.id, id, huella)) ?? { id, estado: "reintentar" };

      const comun = { cajaId: cadena(d.cajaId, 40), fecha: cadena(d.fecha, 10), concepto: cadena(d.concepto), monto: redondear(Number(d.monto)), desglose: desgloseDe(d.desglose) };
      let resultado: Resultado;

      if (factura) {
        const facturaId = await insertarFactura(cliente, factura.valores, usuario.id);
        const { rows } = await cliente.query<{ numero: number }>(`SELECT numero::int AS numero FROM contabilidad.factura_proveedor WHERE id = $1`, [facturaId]);
        resultado = { id: facturaId, numero: rows[0].numero };
      } else if (tipo === "caja_ingreso") {
        resultado = await movimiento(cliente, await registrarIngresoEn(cliente, usuario.id, { ...comun, cuentaIngresoId: cadena(d.cuentaId, 40) }));
      } else if (tipo === "caja_egreso") {
        resultado = await movimiento(cliente, await registrarEgresoEn(cliente, usuario.id, { ...comun, cuentaEgresoId: cadena(d.cuentaId, 40) }));
      } else {
        const comprobanteManual = cadena(d.comprobante, 40).toUpperCase();
        resultado = await movimiento(cliente, await registrarGastoEn(cliente, usuario.id, {
          ...comun,
          entregadoA: cadena(d.entregadoA, 160),
          facturaConComprobante: comprobanteManual !== "",
          comprobanteManual,
          categoriaId: cadena(d.cuentaId, 40) || null,
        }));
      }

      await cliente.query(`UPDATE sync_operacion SET resultado = $2::jsonb WHERE id = $1`, [id, JSON.stringify(resultado)]);
      return { id, estado: "aplicada", resultado };
    });
  } catch (error) {
    const clave = factura ? (await errorDeFactura(error, contexto, factura)).estado : claveDeErrorCaja(error);
    return clave === "error" ? { id, estado: "reintentar" } : { id, estado: "rechazada", error: clave };
  }
}

async function buscarSubida(cliente: PoolClient, usuarioId: string, id: string, huella: string): Promise<RespuestaOperacion | null> {
  const { rows } = await cliente.query<{ usuario_id: string; huella: string; resultado: Resultado }>(
    `SELECT usuario_id, huella, resultado FROM sync_operacion WHERE id = $1`,
    [id],
  );
  const previa = rows[0];
  if (!previa) return null;
  if (previa.usuario_id !== usuarioId) return { id, estado: "rechazada", error: "no_permitido" };
  return { id, estado: "aplicada", resultado: previa.resultado, ...(previa.huella !== huella && { distinta: true as const }) };
}

const yaSubida = (usuario: UsuarioSesion, contexto: ContextoTransaccion, id: string, huella: string) =>
  enTransaccionComo(contexto, (cliente) => buscarSubida(cliente, usuario.id, id, huella));
