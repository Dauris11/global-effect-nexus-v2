"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";

import type { PropsMapaRutaInteractivo } from "./mapa-ruta-interactivo-cliente";

function EsqueletoMapaRuta() {
  return <Skeleton className="h-[min(420px,65svh)] min-h-72 w-full rounded-card" />;
}

/**
 * Carga diferida del mapa interactivo de Leaflet: `leaflet` requiere `window`
 * y solo se descarga en el navegador cuando el usuario entra a la pestaña.
 */
export const MapaRutaInteractivo = dynamic<PropsMapaRutaInteractivo>(
  () => import("./mapa-ruta-interactivo-cliente").then((mod) => mod.MapaRutaInteractivoCliente),
  { ssr: false, loading: EsqueletoMapaRuta },
);
