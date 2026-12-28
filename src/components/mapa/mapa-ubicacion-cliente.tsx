"use client";

import "leaflet/dist/leaflet.css";
import "./mapa.css";

import * as L from "leaflet";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { MapPin, Minus, Plus, School } from "@/components/ui/icon";
import { RADIO_EN_LICEO_M } from "@/lib/habitudes-horario";

import { ATRIBUCION, iconoLiceo, iconoPunto, TESELAS } from "./marcadores";

type Punto = { lat: number; lng: number };

export interface PropsMapaUbicacion {
  /** `null` si el liceo aún no tiene punto en el mapa. */
  liceo: Punto | null;
  nombreLiceo: string;
  persona: Punto | null;
  /** «Tu ubicación» para quien marca; el nombre del profesor para quien revisa. */
  etiquetaPersona: string;
}

const BOTON =
  "flex size-11 items-center justify-center rounded-control border border-linea bg-card text-tinta shadow-card transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-500";

const tema = () => (document.documentElement.classList.contains("dark") ? "oscuro" : "claro");

/**
 * El liceo, el círculo dentro del cual se considera «en el liceo» y dónde estaba el profesor. No es `MapaLaVega`: aquel
 * esconde lo que cae fuera de la provincia, y aquí el punto lejano es justo lo que hay que ver.
 */
export function MapaUbicacionCliente({ liceo, nombreLiceo, persona, etiquetaPersona }: PropsMapaUbicacion) {
  const t = useTranslations("common.mapa");
  const contenedorRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const capaRef = useRef<L.LayerGroup | null>(null);
  const encuadreRef = useRef<() => void>(() => {});

  useEffect(() => {
    const el = contenedorRef.current;
    if (!el) return;
    // En el teléfono se mueve con dos dedos: con uno, el mapa atraparía el desplazamiento de la página.
    const map = L.map(el, { zoomControl: false, scrollWheelZoom: false, dragging: !L.Browser.mobile, maxZoom: 19 });
    const teselas = L.tileLayer(TESELAS[tema()].url, { maxNativeZoom: TESELAS[tema()].maxNativeZoom, maxZoom: 20, attribution: ATRIBUCION }).addTo(map);

    el.classList.add("mapa-la-vega");
    capaRef.current = L.layerGroup().addTo(map);
    mapaRef.current = map;

    const observador = new MutationObserver(() => {
      teselas.options.maxNativeZoom = TESELAS[tema()].maxNativeZoom;
      teselas.setUrl(TESELAS[tema()].url);
    });
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    // Dentro de una ventana que se está abriendo el hueco mide 0: al tomar su tamaño se vuelve a encuadrar.
    const tamano = new ResizeObserver(() => {
      map.invalidateSize();
      encuadreRef.current();
    });
    tamano.observe(el);

    return () => {
      observador.disconnect();
      tamano.disconnect();
      map.remove();
      mapaRef.current = null;
      capaRef.current = null;
    };
  }, []);

  // Las coordenadas sueltas y no los objetos: quien llama los crea en cada pintado y el mapa se reencuadraría solo.
  const [latL, lngL, latP, lngP] = [liceo?.lat, liceo?.lng, persona?.lat, persona?.lng];

  useEffect(() => {
    const map = mapaRef.current;
    const capa = capaRef.current;
    if (!map || !capa) return;
    capa.clearLayers();
    const enLiceo = latL != null && lngL != null ? L.latLng(latL, lngL) : null;
    const enPersona = latP != null && lngP != null ? L.latLng(latP, lngP) : null;
    let limites: L.LatLngBounds | null = null;

    if (enLiceo) {
      limites = enLiceo.toBounds(RADIO_EN_LICEO_M * 2);
      L.circle(enLiceo, { radius: RADIO_EN_LICEO_M, className: "fill-marca-500 stroke-marca-500", weight: 1.5, fillOpacity: 0.12, interactive: false }).addTo(capa);
      L.marker(enLiceo, { icon: iconoLiceo({ aproximado: false, cantidad: 1, activo: false }), title: nombreLiceo, alt: nombreLiceo }).addTo(capa);
    }
    if (enPersona) {
      limites = limites ? limites.extend(enPersona) : enPersona.toBounds(RADIO_EN_LICEO_M * 2);
      if (enLiceo) L.polyline([enLiceo, enPersona], { className: "stroke-marca-700", weight: 2, dashArray: "6 6", interactive: false }).addTo(capa);
      // Encima del liceo: si coinciden, lo que se busca es a la persona.
      L.marker(enPersona, { icon: iconoPunto(), title: etiquetaPersona, alt: etiquetaPersona, zIndexOffset: 1000 }).addTo(capa);
    }

    encuadreRef.current = () => {
      if (limites) map.fitBounds(limites, { padding: [32, 32], maxZoom: 17, animate: false });
    };
    encuadreRef.current();
  }, [latL, lngL, latP, lngP, nombreLiceo, etiquetaPersona]);

  return (
    <div className="space-y-2">
      {/* `isolate`: los botones van por encima del mapa, pero nunca de la barra de guardar ni de una ventana. */}
      <div className="relative isolate">
        <div ref={contenedorRef} role="region" aria-label={t("comprobacion")} className="relative z-0 h-60 w-full overflow-hidden rounded-card border border-linea" />
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
          <button type="button" aria-label={t("acercar")} title={t("acercar")} className={BOTON} onClick={() => mapaRef.current?.zoomIn()}>
            <Plus aria-hidden className="size-5" />
          </button>
          <button type="button" aria-label={t("alejar")} title={t("alejar")} className={BOTON} onClick={() => mapaRef.current?.zoomOut()}>
            <Minus aria-hidden className="size-5" />
          </button>
        </div>
      </div>
      <ul className="text-meta flex flex-wrap items-center gap-x-4 gap-y-1">
        {liceo && (
          <li className="flex items-center gap-1.5">
            <School aria-hidden className="size-4 text-marca-600" />
            {nombreLiceo}
          </li>
        )}
        {persona && (
          <li className="flex items-center gap-1.5">
            <MapPin aria-hidden className="size-4 text-marca-600" />
            {etiquetaPersona}
          </li>
        )}
        {liceo && <li>{t("radio", { m: RADIO_EN_LICEO_M })}</li>}
      </ul>
    </div>
  );
}
