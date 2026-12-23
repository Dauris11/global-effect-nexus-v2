/** Tipos del combustible de la guagua (`server/transporte/combustible.ts`), compartidos con las pantallas. */

export type CargaCombustible = {
  id: string;
  fecha: string;
  galones: number;
  monto: number;
  odometro: number | null;
  estacion: string | null;
  nota: string | null;
  chofer: string;
  /** Nulo en las cargas que anotó el propio chofer, antes de la 0227. */
  registradaPor: string | null;
  anulada: boolean;
  motivoAnulacion: string | null;
  reciboUrl: string | null;
  /** De dónde salió el dinero; nulo en las cargas de antes de la 0228, que solo eran un registro. */
  pagadoCon: string | null;
};

/** Una caja o un banco en pesos del que puede salir el dinero de una carga. */
export type OrigenCombustible = {
  tipo: "caja_chica" | "caja" | "banco";
  id: string;
  nombre: string;
  saldo: number;
  /** Billetes y monedas que hay en la caja; vacío en un banco. */
  desglose: { denominacion: number; tipo: "billete" | "moneda"; cantidad: number }[];
};

/** Por qué no se pudo descontar (o devolver) el dinero. Claves de `transport.combustible.error`. */
export type ErrorPagoCombustible =
  | "origen_invalido"
  | "caja_cerrada"
  | "saldo_insuficiente"
  | "desglose_no_coincide"
  | "denominacion_insuficiente"
  | "sin_comprobante"
  | "codigo_sin_cuenta"
  | "periodo_cerrado"
  | "ya_cerrada"
  | "no_encontrada";

export type RendimientoMes = {
  mes: string;
  cargas: number;
  galones: number;
  monto: number;
  /** Nulo sin dos lecturas de odómetro en el mes. */
  km: number | null;
  /** Nulo con una sola carga en el mes o si a alguna le falta el odómetro: no hay tramo que medir. */
  kmPorGalon: number | null;
};

/** Un salto de odómetro mayor que esto entre lecturas seguidas es casi seguro un error de tecleo. */
export const SALTO_MAXIMO_KM = 3000;

/** Lo exige la base para anular un movimiento bancario. */
export const MOTIVO_MINIMO_ANULAR = 5;
