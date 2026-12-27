import type { TransporteViaje } from "@/lib/transporte";

/** El viaje tal como puede salir a una pantalla sin sesión: el mapa y su estado, sin ids internos del chofer. */
export function viajeParaElPublico<T extends TransporteViaje>(viaje: T): T {
  return {
    ...viaje,
    chofer_id: "",
    incidencias: viaje.incidencias?.map((i) => ({ ...i, chofer_id: "" })),
  };
}
