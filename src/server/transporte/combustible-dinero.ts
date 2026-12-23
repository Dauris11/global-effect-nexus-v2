import type { PoolClient } from "pg";

import type { ErrorPagoCombustible, OrigenCombustible } from "@/lib/combustible";
import { normalizarDesglose, redondear, totalContado, type ConteoDenominacion } from "@/lib/contabilidad/cajas";
import { formatearNumeroComprobante } from "@/lib/contabilidad/comprobantes-rd";
import { fijarAccion } from "@/server/contabilidad/bitacora";
import { construirLineasPorCodigo, ErrorCodigosTransaccion } from "@/server/contabilidad/codigos-transaccion/asiento";

/**
 * El dinero de una carga de combustible (0228): contabilidad elige de dónde sale y aquí se descuenta. Corre dentro
 * de la transacción de quien llama, para que la carga y su pago se guarden juntos o no se guarde nada.
 *
 * Cada origen se contabiliza a su manera, igual que el resto del módulo:
 *   · Caja chica: una salida pendiente con su cuenta de gasto y SIN asiento. El asiento nace en la reposición, que
 *     agrupa las salidas por cuenta; crear uno aquí contaría el gasto dos veces.
 *   · Caja general: un egreso del turno con su asiento.
 *   · Banco: un débito en el libro del banco con su asiento.
 */

const CODIGO_GASTO = "PAS_GASTO_COMBUSTIBLE";

export class RechazoPago extends Error {
  constructor(readonly clave: ErrorPagoCombustible) {
    super(clave);
  }
}

/** Traduce lo que lanzan la base y los códigos de transacción a algo que la pantalla sabe decir. */
export function clavePago(error: unknown): ErrorPagoCombustible | null {
  if (error instanceof RechazoPago) return error.clave;
  if (error instanceof ErrorCodigosTransaccion) return "codigo_sin_cuenta";
  const mensaje = error instanceof Error ? error.message : "";

  return mensaje.includes("período contable está cerrado") ? "periodo_cerrado" : null;
}

type Caja = {
  id: string;
  nombre: string;
  tipo: "caja" | "caja_chica";
  moneda: "DOP" | "USD";
  estado: string;
  abierta: boolean;
  desglose_configurado: boolean;
  saldo_actual: string;
  cuenta_id: string | null;
};

/** Con la fila bloqueada: dos pagos a la vez no pueden gastar el mismo efectivo. */
async function bloquearCaja(cliente: PoolClient, id: string): Promise<Caja> {
  const { rows } = await cliente.query<Caja>(
    `SELECT id, nombre, tipo, moneda, estado, COALESCE(abierta, true) AS abierta, desglose_configurado, saldo_actual,
            COALESCE(cuenta_contable_id, (SELECT cuenta_id FROM contabilidad.codigo_transaccion WHERE codigo = 'CAJ_CAJA_CHICA')) AS cuenta_id
       FROM contabilidad.caja WHERE id = $1 AND eliminada_en IS NULL FOR UPDATE`,
    [id],
  );
  if (!rows[0]) throw new RechazoPago("origen_invalido");

  return rows[0];
}

/** Suma (`signo` 1) o resta (-1) esos billetes y ese saldo. */
async function moverEfectivo(cliente: PoolClient, cajaId: string, billetes: ConteoDenominacion[], monto: number, signo: 1 | -1) {
  for (const b of billetes) {
    const { rowCount } =
      signo === 1
        ? await cliente.query(
            `INSERT INTO contabilidad.caja_desglose (caja_id, denominacion, tipo, cantidad, actualizado_en)
             VALUES ($1, $2, $3, $4, now())
             ON CONFLICT (caja_id, denominacion)
             DO UPDATE SET cantidad = contabilidad.caja_desglose.cantidad + EXCLUDED.cantidad, actualizado_en = now()`,
            [cajaId, b.denominacion, b.tipo, b.cantidad],
          )
        : await cliente.query(
            `UPDATE contabilidad.caja_desglose SET cantidad = cantidad - $3, actualizado_en = now()
              WHERE caja_id = $1 AND denominacion = $2 AND cantidad >= $3`,
            [cajaId, b.denominacion, b.cantidad],
          );
    if (rowCount !== 1) throw new RechazoPago("denominacion_insuficiente");
  }
  await cliente.query(`UPDATE contabilidad.caja SET saldo_actual = saldo_actual + $2::numeric WHERE id = $1`, [
    cajaId,
    (monto * signo).toFixed(2),
  ]);
}

/** El NCF del recibo o, si no trae, el siguiente B11 vigente (gasto sin comprobante del suplidor). */
async function comprobante(cliente: PoolClient, ncf: string | null, usuarioId: string) {
  if (ncf) return { numero: ncf, secuencia: null };
  const { rows: [seq] } = await cliente.query<{ id: string; desde: string; usados: number }>(
    `SELECT id, desde::text AS desde, usados::int AS usados
       FROM contabilidad.comprobante_secuencia
      WHERE tipo = 'B11' AND vigente IS NOT FALSE AND usados < cantidad
      ORDER BY desde, creado_en LIMIT 1 FOR UPDATE`,
  );
  if (!seq) throw new RechazoPago("sin_comprobante");
  await cliente.query(
    `UPDATE contabilidad.comprobante_secuencia SET usados = usados + 1, actualizado_por = $2, actualizado_en = now() WHERE id = $1`,
    [seq.id, usuarioId],
  );

  return { numero: formatearNumeroComprobante("B11", Number(seq.desde) + seq.usados), secuencia: seq.id };
}

async function cuentaDelGasto(cliente: PoolClient): Promise<string> {
  const { rows } = await cliente.query<{ id: string }>(
    `SELECT cc.id FROM contabilidad.codigo_transaccion ct JOIN contabilidad.cuenta_contable cc ON cc.id = ct.cuenta_id
      WHERE ct.codigo = $1 AND cc.activa AND cc.admite_movimiento`,
    [CODIGO_GASTO],
  );
  if (!rows[0]) throw new RechazoPago("codigo_sin_cuenta");

  return rows[0].id;
}

async function asentar(
  cliente: PoolClient,
  d: { fecha: string; concepto: string; monto: number; cuentaHaber: string; origenTabla: string; origenId: string },
): Promise<string> {
  const lineas = await construirLineasPorCodigo(
    cliente,
    [{ codigo: CODIGO_GASTO, monto: d.monto, descripcion: d.concepto }],
    [{ cuenta_id: d.cuentaHaber, debe: 0, haber: d.monto, descripcion: d.concepto }],
  );
  const { rows } = await cliente.query<{ id: string }>(
    `SELECT contabilidad.crear_asiento($1::date, $2, 'automatico', $3, $4::uuid, $5::jsonb) AS id`,
    [d.fecha, d.concepto, d.origenTabla, d.origenId, JSON.stringify(lineas)],
  );

  return rows[0].id;
}

export type PagoCombustible = {
  cargaId: string;
  usuarioId: string;
  origen: { tipo: OrigenCombustible["tipo"]; id: string };
  fecha: string;
  monto: number;
  concepto: string;
  /** Quién recibió el efectivo: el chofer. */
  entregadoA: string;
  ncf: string | null;
  desglose: { denominacion: number; cantidad: number }[];
};

/** Descuenta el dinero de la carga y la enlaza con su movimiento y su asiento. */
export async function pagarCarga(cliente: PoolClient, d: PagoCombustible): Promise<void> {
  const monto = redondear(d.monto);

  await fijarAccion(cliente, "crear", "Carga de combustible");

  if (d.origen.tipo === "banco") {
    const { rows: [banco] } = await cliente.query<{ id: string; cuenta_contable_id: string | null }>(
      `SELECT id, cuenta_contable_id FROM contabilidad.cuenta_bancaria WHERE id = $1 AND estado = 'activa' AND moneda = 'DOP' FOR UPDATE`,
      [d.origen.id],
    );
    if (!banco) throw new RechazoPago("origen_invalido");
    if (!banco.cuenta_contable_id) throw new RechazoPago("codigo_sin_cuenta");
    const { rows: [mov] } = await cliente.query<{ id: string }>(
      `INSERT INTO contabilidad.movimiento_bancario
         (numero, cuenta_id, periodo_id, fecha, tipo, monto, moneda, monto_dop, concepto, beneficiario, origen_tabla, origen_id, creado_por)
       VALUES (contabilidad.siguiente_numero('MB'), $1, contabilidad.periodo_para($2::date), $2::date, 'debito', $3::numeric, 'DOP',
               $3::numeric, $4, $5, 'transporte_carga_combustible', $6, $7)
       RETURNING id`,
      [banco.id, d.fecha, monto.toFixed(2), d.concepto, d.entregadoA, d.cargaId, d.usuarioId],
    );
    const asiento = await asentar(cliente, { ...d, monto, cuentaHaber: banco.cuenta_contable_id, origenTabla: "transporte_carga_combustible", origenId: d.cargaId });

    await cliente.query(
      `UPDATE transporte_carga_combustible SET cuenta_bancaria_id = $2, movimiento_bancario_id = $3, asiento_id = $4 WHERE id = $1`,
      [d.cargaId, banco.id, mov.id, asiento],
    );

    return;
  }

  const caja = await bloquearCaja(cliente, d.origen.id);

  if (caja.estado !== "activa" || caja.moneda !== "DOP" || caja.tipo !== d.origen.tipo) throw new RechazoPago("origen_invalido");
  if (caja.tipo === "caja" && !caja.abierta) throw new RechazoPago("caja_cerrada");
  if (!caja.cuenta_id) throw new RechazoPago("codigo_sin_cuenta");
  if (redondear(Number(caja.saldo_actual)) < monto) throw new RechazoPago("saldo_insuficiente");

  const billetes = normalizarDesglose("DOP", d.desglose);
  if (billetes.length === 0 || Math.abs(redondear(totalContado(billetes)) - monto) > 0.005) throw new RechazoPago("desglose_no_coincide");

  await moverEfectivo(cliente, caja.id, billetes, monto, -1);
  const cuentaGasto = await cuentaDelGasto(cliente);
  const chica = caja.tipo === "caja_chica";
  const ncf = chica ? await comprobante(cliente, d.ncf, d.usuarioId) : { numero: d.ncf, secuencia: null };
  const { rows: [mov] } = await cliente.query<{ id: string }>(
    `INSERT INTO contabilidad.caja_movimiento
       (numero, caja_id, fecha, periodo_id, tipo, monto, concepto, entregado_a, factura_con_comprobante, comprobante_numero,
        comprobante_secuencia_id, cuenta_gasto_id, cuenta_contrapartida_id, desglose, estado, creado_por)
     VALUES (contabilidad.siguiente_numero('CJ'), $1, $2::date, contabilidad.periodo_para($2::date), $3, $4::numeric, $5, $6, $7, $8,
             $9, $10, $11, $12::jsonb, 'pendiente', $13)
     RETURNING id`,
    [
      caja.id, d.fecha, chica ? "gasto" : "egreso", monto.toFixed(2), d.concepto, d.entregadoA, Boolean(d.ncf), ncf.numero,
      ncf.secuencia, chica ? cuentaGasto : null, chica ? null : cuentaGasto, JSON.stringify(billetes), d.usuarioId,
    ],
  );
  const asiento = chica
    ? null
    : await asentar(cliente, { ...d, monto, cuentaHaber: caja.cuenta_id, origenTabla: "caja_movimiento", origenId: mov.id });

  await cliente.query(`UPDATE transporte_carga_combustible SET caja_id = $2, caja_movimiento_id = $3, asiento_id = $4 WHERE id = $1`, [
    d.cargaId, caja.id, mov.id, asiento,
  ]);
}

/**
 * Anula la carga y devuelve su dinero: el efectivo vuelve a la caja, el débito del banco se anula y el asiento se
 * revierte. Lo que ya cerró (caja repuesta o cuadrada, banco conciliado) no se deshace desde aquí.
 */
export async function anularPago(cliente: PoolClient, cargaId: string, usuarioId: string, motivo: string): Promise<void> {
  const { rows: [carga] } = await cliente.query<{
    caja_id: string | null;
    caja_movimiento_id: string | null;
    movimiento_bancario_id: string | null;
    asiento_id: string | null;
  }>(
    `SELECT caja_id, caja_movimiento_id, movimiento_bancario_id, asiento_id
       FROM transporte_carga_combustible WHERE id = $1 AND anulada_en IS NULL FOR UPDATE`,
    [cargaId],
  );
  if (!carga) throw new RechazoPago("no_encontrada");

  await fijarAccion(cliente, "anular", motivo);

  if (carga.caja_id && carga.caja_movimiento_id) {
    const caja = await bloquearCaja(cliente, carga.caja_id);
    if (caja.tipo === "caja" && !caja.abierta) throw new RechazoPago("caja_cerrada");
    const { rows: [mov] } = await cliente.query<{ monto: string; desglose: ConteoDenominacion[] | null }>(
      `UPDATE contabilidad.caja_movimiento SET estado = 'anulado' WHERE id = $1 AND estado = 'pendiente' RETURNING monto, desglose`,
      [carga.caja_movimiento_id],
    );
    if (!mov) throw new RechazoPago("ya_cerrada");
    await moverEfectivo(cliente, caja.id, normalizarDesglose("DOP", mov.desglose ?? []), Number(mov.monto), 1);
  }

  if (carga.movimiento_bancario_id) {
    const { rowCount } = await cliente.query(
      `UPDATE contabilidad.movimiento_bancario
          SET estado = 'anulado', anulado_por = $2, anulado_en = now(), motivo_anulacion = $3
        WHERE id = $1 AND estado = 'vigente' AND conciliacion_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM contabilidad.conciliacion_partida p JOIN contabilidad.asiento_linea l ON l.id = p.asiento_linea_id
                           WHERE l.asiento_id = $4 AND p.anulado_en IS NULL)`,
      [carga.movimiento_bancario_id, usuarioId, motivo, carga.asiento_id],
    );
    if (!rowCount) throw new RechazoPago("ya_cerrada");
  }

  const contra = carga.asiento_id
    ? (await cliente.query<{ id: string }>(`SELECT contabilidad.revertir_asiento($1, $2) AS id`, [carga.asiento_id, `Anulación de combustible: ${motivo}`.slice(0, 200)])).rows[0].id
    : null;

  await cliente.query(
    `UPDATE transporte_carga_combustible
        SET anulada_en = now(), anulada_por = $2, motivo_anulacion = $3, contra_asiento_id = $4 WHERE id = $1`,
    [cargaId, usuarioId, motivo, contra],
  );
}
