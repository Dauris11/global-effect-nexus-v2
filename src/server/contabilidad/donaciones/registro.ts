import type { PoolClient } from "pg";

import { fijarAccion } from "@/server/contabilidad/bitacora";
import { construirLineasPorCodigo } from "@/server/contabilidad/codigos-transaccion/asiento";
import { armarAsientoDonacion } from "@/server/contabilidad/donaciones/asiento";

/** Una donación recibida con su asiento, dentro de una transacción ya abierta. La usan el portal y la sincronización de la app. */

/** `message` es lo que enseña el portal; `clave`, lo que traduce la app. */
export class RechazoDonacion extends Error {
  constructor(readonly clave: "periodo_cerrado" | "banco_sin_cuenta", mensaje: string) {
    super(mensaje);
  }
}

export type DatosDonacion = {
  terceroId: string;
  fecha: string;
  clase: "efectivo" | "especie";
  tratamiento: "exento" | "gravado";
  moneda: "DOP" | "USD";
  /** Pesos por dólar; 1 si la donación es en pesos. */
  tasa: number;
  monto: number;
  descripcionEspecie?: string;
  valorEstimadoTasacion?: number;
  fondoId: string;
  proyectoId?: string;
  cuentaBancariaId?: string;
  cuentaDestinoEspecieId?: string;
  comprobanteExternoNumero?: string;
  notas?: string;
};

export async function registrarDonacionEn(cliente: PoolClient, usuarioId: string, datos: DatosDonacion): Promise<string> {
  const montoDop = datos.moneda === "USD" ? datos.monto * datos.tasa : datos.monto;

  await fijarAccion(cliente, "registrar_donacion");

  // `periodo_para` crea el período si aún no existe; el estado se mira
  // aparte porque un mes cerrado no debe recibir donaciones nuevas.
  const { rows: perRows } = await cliente.query<{ id: string }>(
    `SELECT contabilidad.periodo_para($1::date) AS id`,
    [datos.fecha]
  );
  const periodoId = perRows[0].id;
  const { rows: estRows } = await cliente.query<{ estado: string }>(
    `SELECT estado FROM contabilidad.periodo_contable WHERE id = $1`,
    [periodoId]
  );
  if (estRows[0]?.estado !== "abierto") {
    throw new RechazoDonacion("periodo_cerrado", "No hay un período contable abierto para la fecha indicada");
  }

  // Obtener siguiente número
  const { rows: secRows } = await cliente.query<{ num: string }>(
    `SELECT contabilidad.siguiente_numero('DON')::text AS num`
  );
  const numero = Number(secRows[0].num);

  const glosa = datos.clase === "efectivo"
    ? `Ingreso por donación en efectivo #${numero}`
    : `Recepción de donación en especie #${numero}: ${datos.descripcionEspecie}`;

  // El asiento se lleva en pesos (`monto_dop`): la moneda original queda
  // en la donación, porque `asiento` no tiene moneda ni tasa. Las cuentas
  // de ingreso salen de los códigos de transacción (Configuración
  // contable); el banco es la elección de quien registra.
  let cuentaBancoContableId: string | null = null;
  if (datos.clase === "efectivo") {
    const { rows: bcoRows } = await cliente.query<{ cuenta_contable_id: string }>(
      `SELECT cuenta_contable_id FROM contabilidad.cuenta_bancaria WHERE id = $1`,
      [datos.cuentaBancariaId]
    );
    cuentaBancoContableId = bcoRows[0]?.cuenta_contable_id ?? null;
    if (!cuentaBancoContableId) {
      throw new RechazoDonacion("banco_sin_cuenta", "La cuenta bancaria elegida no tiene cuenta contable asignada");
    }
  }
  const { partidas, lineasExtra } = armarAsientoDonacion({
    clase: datos.clase,
    moneda: datos.moneda,
    montoDop,
    cuentaBancoContableId,
    cuentaDestinoEspecieId: datos.cuentaDestinoEspecieId,
  });
  const lineas = await construirLineasPorCodigo(
    cliente,
    partidas,
    lineasExtra.map((l) => ({ ...l, cuenta_id: l.cuenta_id as string })),
  );

  const { rows: asientoRows } = await cliente.query<{ id: string }>(
    `SELECT contabilidad.crear_asiento($1::date, $2, 'manual', NULL, NULL, $3::jsonb) AS id`,
    [datos.fecha, glosa, JSON.stringify(lineas)]
  );
  const asientoId = asientoRows[0].id;

  // Insertar registro de donación
  const { rows: donRows } = await cliente.query<{ id: string }>(
    `INSERT INTO contabilidad.donacion (
       numero, tercero_id, fecha, periodo_id, clase, tratamiento,
       moneda, tasa, monto, monto_dop, descripcion_especie,
       valor_estimado_tasacion, fondo_id, proyecto_id,
       cuenta_bancaria_id, asiento_id, comprobante_externo_numero,
       notas, estado, creado_por, confirmado_por, confirmado_en
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'confirmada', $19, $19, now())
     RETURNING id`,
    [
      numero,
      datos.terceroId,
      datos.fecha,
      periodoId,
      datos.clase,
      datos.tratamiento,
      datos.moneda,
      datos.tasa,
      datos.monto,
      montoDop,
      datos.descripcionEspecie?.trim() || null,
      datos.valorEstimadoTasacion || null,
      datos.fondoId,
      datos.proyectoId || null,
      datos.cuentaBancariaId || null,
      asientoId,
      datos.comprobanteExternoNumero?.trim() || null,
      datos.notas?.trim() || null,
      usuarioId,
    ]
  );

  return donRows[0].id;
}
