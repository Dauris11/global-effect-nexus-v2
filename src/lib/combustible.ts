/** Tipos del combustible de la guagua (`server/transporte/combustible.ts`), compartidos con las pantallas. */

export type CargaCombustible = {
  id: string;
  fecha: string;
  galones: number;
  monto: number;
  odometro: number;
  estacion: string | null;
  nota: string | null;
  chofer: string;
  anulada: boolean;
  motivoAnulacion: string | null;
  reciboUrl: string | null;
};

export type RendimientoMes = {
  mes: string;
  cargas: number;
  galones: number;
  monto: number;
  km: number;
  /** Nulo con una sola carga en el mes: no hay tramo que medir. */
  kmPorGalon: number | null;
};

/** Un salto de odómetro mayor que esto entre lecturas seguidas es casi seguro un error de tecleo. */
export const SALTO_MAXIMO_KM = 3000;
