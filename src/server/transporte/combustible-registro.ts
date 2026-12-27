import type { PoolClient } from "pg";

import { SALTO_MAXIMO_KM, type ErrorPagoCombustible, type OrigenCombustible } from "@/lib/combustible";
import { ncfValido } from "@/lib/contabilidad/identificacion";
import { claveDia } from "@/lib/fechas";

import { choferesActivos, ultimoOdometro } from "./combustible";
import { pagarCarga } from "./combustible-dinero";

/** Revisar y guardar una carga de combustible con su pago. La usan el portal y la sincronización de la app. */

export type ErrorCarga =
  | "chofer_invalido" | "fecha_invalida" | "galones_invalidos" | "monto_invalido" | "ncf_invalido" | "odometro_invalido" | "odometro_retrocede"
  | Extract<ErrorPagoCombustible, "origen_invalido">;

export type DatosCarga = {
  chofer: string;
  fecha: string;
  galones: number | null;
  monto: number | null;
  odometro: number | null;
  estacion: string;
  nota: string;
  ncf: string;
  origen: { tipo: OrigenCombustible["tipo"]; id: string } | null;
  desglose: { denominacion: number; cantidad: number }[];
};

export type CargaRevisada = Omit<DatosCarga, "galones" | "monto" | "origen"> & {
  galones: number;
  monto: number;
  origen: NonNullable<DatosCarga["origen"]>;
  nombreChofer: string;
};

export async function revisarCarga(d: DatosCarga): Promise<CargaRevisada | { error: ErrorCarga; ultimo?: number }> {
  const { galones, monto, odometro, origen, fecha } = d;
  const ncf = d.ncf.trim().toUpperCase();
  const quien = (await choferesActivos()).find((c) => c.id === d.chofer);
  if (!quien) return { error: "chofer_invalido" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > claveDia()) return { error: "fecha_invalida" };
  if (galones === null || !(galones > 0 && galones < 200)) return { error: "galones_invalidos" };
  if (monto === null || !(monto > 0 && monto < 1e8)) return { error: "monto_invalido" };
  if (!origen) return { error: "origen_invalido" };
  if (ncf && !ncfValido(ncf)) return { error: "ncf_invalido" };
  if (odometro !== null && (!Number.isInteger(odometro) || odometro < 0 || odometro > 9_999_999)) return { error: "odometro_invalido" };

  // El odómetro solo sube; un salto enorme es un dígito de más. Se compara con lo último conocido.
  const ultimo = odometro === null ? null : await ultimoOdometro();
  if (odometro !== null && ultimo !== null && (odometro < ultimo || odometro - ultimo > SALTO_MAXIMO_KM)) return { error: "odometro_retrocede", ultimo };

  return { ...d, galones, monto, origen, ncf, estacion: d.estacion.trim().slice(0, 120), nota: d.nota.trim().slice(0, 500), nombreChofer: quien.nombre };
}

/** La carga y su pago, en la transacción de quien llama: o quedan los dos o no queda nada. */
export async function insertarCarga(cliente: PoolClient, usuarioId: string, d: CargaRevisada, recibo: { ruta: string; nombre: string | null } | null): Promise<string> {
  const { rows } = await cliente.query<{ id: string }>(
    `INSERT INTO transporte_carga_combustible (chofer_id, fecha, galones, monto, odometro, estacion, recibo_ruta, recibo_nombre, nota, registrado_por)
     VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [d.chofer, d.fecha, d.galones, d.monto, d.odometro, d.estacion || null, recibo?.ruta ?? null, recibo?.nombre ?? null, d.nota || null, usuarioId],
  );

  await pagarCarga(cliente, {
    cargaId: rows[0].id,
    usuarioId,
    origen: d.origen,
    fecha: d.fecha,
    monto: d.monto,
    concepto: ["Combustible de la guagua", d.estacion].filter(Boolean).join(" · ").slice(0, 200),
    entregadoA: d.nombreChofer,
    ncf: d.ncf || null,
    desglose: d.desglose,
  });

  return rows[0].id;
}
