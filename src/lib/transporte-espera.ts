/**
 * Tipos de la espera del viaje de la noche (`server/transporte/espera.ts`). Viven en `lib/` porque los usa
 * la pantalla del estudiante y la del chofer, que son componentes cliente.
 */

export type PasajeroEspera = {
  clave: string;
  nombre: string;
  parada: string;
  listo: boolean;
  salio: boolean;
  abordo: boolean;
  /** Quién lo marcó como «ya se fue». */
  salioPor: string | null;
  esYo: boolean;
  loInvite: boolean;
  puedeListo: boolean;
  puedeSalio: boolean;
  puedeVolver: boolean;
};

export type EstadoEspera = {
  horarioId: string;
  nombre: string;
  horaSalida: string;
  esperaATodos: boolean;
  viaje: "pendiente" | "en_curso" | "terminado";
  /** Pasajeros que siguen en la lista (sin los que se fueron). */
  total: number;
  listos: number;
  todosListos: boolean;
  /** Ya se avisó al chofer que todos están listos. */
  llamado: boolean;
  enViaje: boolean;
  pasajeros: PasajeroEspera[];
};
