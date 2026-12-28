"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";

import type { PropsMapaUbicacion } from "./mapa-ubicacion-cliente";

/** Leaflet toca `window` al importarse: el mapa se carga solo en el navegador, con un hueco de su misma altura. */
export const MapaUbicacion = dynamic<PropsMapaUbicacion>(() => import("./mapa-ubicacion-cliente").then((m) => m.MapaUbicacionCliente), {
  ssr: false,
  loading: () => <Skeleton className="h-60 w-full rounded-card" />,
});
