import type { TransporteViaje } from "@/lib/transporte";

/** El viaje tal como puede salir a una pantalla sin sesión: el mapa y su estado, sin quién maneja ni lo que escribió: de una incidencia sale solo su tipo. */
export function viajeParaElPublico<T extends TransporteViaje>(viaje: T): T {
  return {
    ...viaje,
    chofer_id: "",
    chofer_nombre: "",
    incidencias: viaje.incidencias?.map((i) => ({ ...i, chofer_id: "", chofer_nombre: "", descripcion: "" })),
  };
}
