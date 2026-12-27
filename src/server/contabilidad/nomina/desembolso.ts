import type { PoolClient } from "pg";

import {
  claveDenominacion,
  normalizarDesglose,
  redondear,
  totalContado,
  type ConteoDenominacion,
} from "@/lib/contabilidad/cajas";
import { bloquearCaja, Rechazo } from "@/server/contabilidad/cajas/registro";

/** El pago sale de una caja y todavía no se dijo con qué billetes: la pantalla los pide con esto. */
export type DesglosePedido = {
  caja: string;
  monto: number;
  disponible: { denominacion: number; tipo: "billete" | "moneda"; cantidad: number }[];
};

export class FaltaDesglose extends Error {
  constructor(readonly pedido: DesglosePedido) {
    super("desglose_requerido");
  }
}

/** El neto lleva centavos y en pesos no hay moneda para pagarlos: ningún desglose cuadraría. */
export class NetoConCentavos extends Error {}

export type SalidaDeCaja = { cajaId: string; monto: number; desglose: ConteoDenominacion[] };

/**
 * Comprueba que la caja elegida puede pagar esta nómina y la deja bloqueada. Va ANTES del asiento: si la caja no existe,
 * está cerrada o no le alcanza, no se escribe nada.
 */
export async function revisarSalidaDeCaja(
  cliente: PoolClient,
  cuentaId: string,
  monto: number,
  desglose: readonly { denominacion: number; cantidad: number }[],
): Promise<SalidaDeCaja> {
  const { rows: [fila] } = await cliente.query<{ id: string }>(
    `SELECT id FROM contabilidad.caja
      WHERE cuenta_contable_id = $1::uuid AND estado = 'activa' AND eliminada_en IS NULL AND tipo = 'caja'
      ORDER BY (moneda = 'DOP') DESC, codigo
      LIMIT 1`,
    [cuentaId],
  );
  if (!fila) throw new Rechazo("no_encontrada");

  const caja = await bloquearCaja(cliente, fila.id);
  if (!caja.abierta) throw new Rechazo("caja_cerrada");
  // La nómina se calcula en pesos: de una caja en dólares no salen esos billetes.
  if (caja.moneda !== "DOP") throw new Rechazo("moneda_distinta");
  if (redondear(Number(caja.saldo_actual)) < monto) throw new Rechazo("saldo_insuficiente");
  if (Math.abs(monto - Math.round(monto)) > 0.005) throw new NetoConCentavos();

  const { rows: disponible } = await cliente.query<DesglosePedido["disponible"][number]>(
    `SELECT denominacion::float8 AS denominacion, tipo, cantidad::int AS cantidad
       FROM contabilidad.caja_desglose WHERE caja_id = $1 ORDER BY denominacion DESC FOR UPDATE`,
    [caja.id],
  );
  if (desglose.length === 0) throw new FaltaDesglose({ caja: caja.nombre, monto, disponible });

  const limpio = normalizarDesglose(caja.moneda, desglose);
  if (Math.abs(redondear(totalContado(limpio)) - monto) > 0.005) throw new Rechazo("desglose_no_coincide");
  const existencias = new Map(disponible.map((d) => [claveDenominacion(d.denominacion), d.cantidad]));
  if (limpio.some((d) => d.cantidad > (existencias.get(claveDenominacion(d.denominacion)) ?? 0))) {
    throw new Rechazo("denominacion_insuficiente");
  }
  return { cajaId: caja.id, monto, desglose: limpio };
}

/** Anota el egreso, descuenta los billetes y baja el saldo. El asiento es el de la nómina: aquí no se crea otro. */
export async function registrarSalidaDeCaja(
  cliente: PoolClient,
  salida: SalidaDeCaja,
  datos: { fecha: string; concepto: string; usuarioId: string },
): Promise<void> {
  await cliente.query(
    `INSERT INTO contabilidad.caja_movimiento
       (numero, caja_id, fecha, periodo_id, tipo, monto, concepto, desglose, estado, creado_por)
     VALUES (contabilidad.siguiente_numero('CJ'), $1, $2::date, contabilidad.periodo_para($2::date),
             'egreso', $3::numeric, $4, $5::jsonb, 'pendiente', $6)`,
    [salida.cajaId, datos.fecha, salida.monto.toFixed(2), datos.concepto, JSON.stringify(salida.desglose), datos.usuarioId],
  );
  for (const d of salida.desglose) {
    await cliente.query(
      `UPDATE contabilidad.caja_desglose SET cantidad = cantidad - $3, actualizado_en = now()
        WHERE caja_id = $1 AND denominacion = $2`,
      [salida.cajaId, d.denominacion, d.cantidad],
    );
  }
  await cliente.query(
    `UPDATE contabilidad.caja SET saldo_actual = saldo_actual - $2::numeric WHERE id = $1`,
    [salida.cajaId, salida.monto.toFixed(2)],
  );
}
