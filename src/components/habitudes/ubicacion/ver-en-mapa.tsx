"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { MapaUbicacion } from "@/components/mapa/mapa-ubicacion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MapPinned } from "@/components/ui/icon";
import { estadoDeUbicacion } from "@/lib/habitudes-horario";

export type EvidenciaEnMapa = {
  liceo: string;
  profesor: string;
  latitud?: number | null;
  longitud?: number | null;
  liceo_latitud?: number | null;
  liceo_longitud?: number | null;
  en_liceo?: boolean | null;
  distancia_m?: number | null;
};

/** Abre el mapa de UNA evidencia. En una ventana y no en cada tarjeta: una galería larga montaría decenas de mapas a la vez. */
export function VerEnMapa({ evidencia: e }: { evidencia: EvidenciaEnMapa }) {
  const t = useTranslations("habitudes.horario");
  const [abierto, setAbierto] = useState(false);

  // Sin posición del profesor no hay nada que comprobar en el mapa.
  if (e.latitud == null || e.longitud == null) return null;
  const liceo = e.liceo_latitud != null && e.liceo_longitud != null ? { lat: e.liceo_latitud, lng: e.liceo_longitud } : null;

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setAbierto(true)}>
        <MapPinned aria-hidden />
        {t("verEnMapa")}
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("mapaTitulo", { profesor: e.profesor, liceo: e.liceo })}</DialogTitle>
          </DialogHeader>
          <p className="text-meta flex flex-wrap items-center gap-2 tabular-nums">
            <StatusBadge status={estadoDeUbicacion(e)} />
            {e.distancia_m != null && t("aMetros", { m: e.distancia_m })}
          </p>
          <MapaUbicacion liceo={liceo} nombreLiceo={e.liceo} persona={{ lat: e.latitud, lng: e.longitud }} etiquetaPersona={e.profesor} />
        </DialogContent>
      </Dialog>
    </>
  );
}
