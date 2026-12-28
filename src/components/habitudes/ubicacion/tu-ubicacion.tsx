"use client";

import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { MapaUbicacion } from "@/components/mapa/mapa-ubicacion";
import { Button } from "@/components/ui/button";
import { LocateFixed } from "@/components/ui/icon";
import { evaluarUbicacion } from "@/lib/habitudes-horario";

import type { Ubicacion } from "./use-ubicacion";

/**
 * Dónde está el profesor respecto al liceo, antes de guardar. Es una estimación para que se vea a sí mismo en el mapa: la
 * distancia que vale la calcula el servidor con las coordenadas guardadas del liceo.
 */
export function TuUbicacion({
  ubicacion,
  reintentar,
  liceo,
  nombreLiceo,
}: {
  ubicacion: Ubicacion;
  reintentar: () => void;
  liceo: { lat: number | null; lng: number | null };
  nombreLiceo: string;
}) {
  const t = useTranslations("habitudes.horario");
  const posicion = ubicacion.estado === "lista" ? { lat: ubicacion.lat, lng: ubicacion.lng } : null;
  const estimada = posicion && evaluarUbicacion(liceo, posicion);
  const punto = liceo.lat != null && liceo.lng != null ? { lat: liceo.lat, lng: liceo.lng } : null;

  return (
    <div className="space-y-3 rounded-card border border-linea p-3">
      <div className="flex items-start gap-3" aria-live="polite">
        <LocateFixed aria-hidden className="mt-0.5 size-5 shrink-0 text-tinta-2" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-label">{t("tuUbicacion")}</p>
          <p className="text-meta">
            {ubicacion.estado === "buscando" && t("buscandoUbicacion")}
            {ubicacion.estado === "sin_permiso" && t("sinUbicacion")}
            {estimada && (estimada.distancia_m == null ? t("liceoSinUbicacion") : t("aMetrosDelLiceo", { m: estimada.distancia_m }))}
          </p>
        </div>
        {estimada?.en_liceo != null && <StatusBadge status={estimada.en_liceo ? "en_liceo" : "fuera_del_liceo"} />}
        {ubicacion.estado !== "buscando" && (
          <Button type="button" variant="ghost" size="sm" onClick={reintentar}>
            {t(posicion ? "actualizarUbicacion" : "reintentar")}
          </Button>
        )}
      </div>
      {(punto || posicion) && <MapaUbicacion liceo={punto} nombreLiceo={nombreLiceo} persona={posicion} etiquetaPersona={t("tuUbicacion")} />}
    </div>
  );
}
