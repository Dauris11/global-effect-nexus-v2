"use client";

import "leaflet/dist/leaflet.css";
import "@/components/mapa/mapa.css";

import * as L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { escaparHtml } from "@/components/mapa/marcadores";
import { Layers, LocateFixed, Minus, Plus } from "@/components/ui/icon";
import { BOUNDS_LEAFLET_LA_VEGA, CENTRO_LA_VEGA, enlaceComoLlegar } from "@/lib/la-vega-geografia";
import { AZUL, BLANCO } from "@/lib/paleta";
import type { TransporteParada } from "@/lib/transporte";

/**
 * Mapa interactivo estilo Google Maps (teselas `mt{s}.google.com`) con calles,
 * colores, lugares de interés y cambio entre vista Mapa y Satélite.
 */

export interface PropsMapaRutaInteractivo {
  paradas: readonly TransporteParada[];
  guagua: { lat: number; lng: number } | null;
  enCamino: boolean;
  paradaDestacada?: string | null;
  vivienda?: { lat: number; lng: number; direccion: string | null } | null;
}

const BOTON_MAPA =
  "flex size-10 items-center justify-center rounded-control border border-linea bg-card text-tinta shadow-card transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-500";

const urlGoogleMaps = (satelite: boolean, locale: string) =>
  `https://mt{s}.google.com/vt/lyrs=${satelite ? "y" : "m"}&hl=${locale}&x={x}&y={y}&z={z}`;

const ATRIBUCION_GOOGLE = "&copy; Google Maps";

const SVG_BUS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>';

const SVG_CASA =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

function iconoParada(numero: number, destacada: boolean): L.DivIcon {
  const clase = destacada
    ? "bg-marca-500 text-white border-2 border-white shadow-elevada scale-110"
    : "bg-card text-tinta border-2 border-marca-500 shadow-card";

  return L.divIcon({
    className: "ge-marcador-parada",
    html: `<span class="flex size-7 items-center justify-center rounded-full text-xs font-semibold ${clase}">${numero}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function iconoCasa(): L.DivIcon {
  return L.divIcon({
    className: "ge-marcador-casa",
    html: `<span class="flex size-8 items-center justify-center rounded-full border-2 border-white bg-tinta text-background shadow-card">${SVG_CASA}</span>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

function iconoGuagua(): L.DivIcon {
  return L.divIcon({
    className: "ge-marcador-guagua",
    html: `<span class="relative flex size-10 items-center justify-center rounded-full border-2 border-white bg-marca-500 text-white shadow-elevada"><span class="absolute inset-0 animate-ping rounded-full bg-marca-500/40"></span><span class="relative">${SVG_BUS}</span></span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -20],
  });
}

export function MapaRutaInteractivoCliente({
  paradas,
  guagua,
  enCamino,
  paradaDestacada,
  vivienda,
}: PropsMapaRutaInteractivo) {
  const t = useTranslations("transport.seguimiento");
  const locale = useLocale();
  const [satelite, setSatelite] = useState(false);

  const contenedorRef = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const teselasRef = useRef<L.TileLayer | null>(null);
  const rutaLayerRef = useRef<L.LayerGroup | null>(null);
  const guaguaMarkerRef = useRef<L.Marker | null>(null);
  const boundsRutaRef = useRef<L.LatLngBounds | null>(null);

  // Inicializar el mapa una sola vez.
  useEffect(() => {
    const el = contenedorRef.current;
    if (!el || mapaRef.current) return;

    const map = L.map(el, {
      center: CENTRO_LA_VEGA,
      zoom: 13,
      minZoom: 11,
      maxZoom: 20,
      zoomControl: false,
      maxBounds: L.latLngBounds(BOUNDS_LEAFLET_LA_VEGA).pad(0.25),
    });

    const capa = L.tileLayer(urlGoogleMaps(false, locale), {
      subdomains: ["0", "1", "2", "3"],
      attribution: ATRIBUCION_GOOGLE,
      maxZoom: 20,
    }).addTo(map);

    const rutaLayer = L.layerGroup().addTo(map);

    mapaRef.current = map;
    teselasRef.current = capa;
    rutaLayerRef.current = rutaLayer;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapaRef.current = null;
      teselasRef.current = null;
      rutaLayerRef.current = null;
      guaguaMarkerRef.current = null;
    };
  }, [locale]);

  // Cambiar entre vista Mapa y Satélite.
  useEffect(() => {
    teselasRef.current?.setUrl(urlGoogleMaps(satelite, locale));
  }, [satelite, locale]);

  // Pintar paradas, polilínea de ruta estilo Google Maps y vivienda cuando cambian.
  useEffect(() => {
    const map = mapaRef.current;
    const layer = rutaLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const puntos: [number, number][] = [];

    if (paradas.length >= 2) {
      const coords = paradas.map((p): [number, number] => [p.lat, p.lng]);
      L.polyline(coords, { color: BLANCO, weight: 7, opacity: 0.9 }).addTo(layer);
      L.polyline(coords, { color: AZUL, weight: 4, opacity: 0.95 }).addTo(layer);
    }

    paradas.forEach((p, idx) => {
      puntos.push([p.lat, p.lng]);
      const esMia = Boolean(paradaDestacada && p.nombre === paradaDestacada);
      const etiquetaParada = esMia
        ? `<p class="text-xs font-semibold text-marca-700">${escaparHtml(t("tuParada", { parada: p.nombre }))}</p>`
        : `<p class="text-xs font-semibold text-tinta">${escaparHtml(p.nombre)}</p>`;
      const meta = `<p class="text-xs text-tinta-2">${escaparHtml(t("parada", { num: idx + 1 }))}${p.minutos_estimados > 0 ? ` · ${escaparHtml(t("minutos", { min: p.minutos_estimados }))}` : ""}</p>`;
      const enlace = `<a href="${enlaceComoLlegar(p.lat, p.lng)}" target="_blank" rel="noopener noreferrer" class="mt-1 inline-block text-xs font-medium text-marca-700 underline">${escaparHtml(t("comoLlegar"))}</a>`;

      const marker = L.marker([p.lat, p.lng], { icon: iconoParada(idx + 1, esMia) })
        .bindPopup(`<div class="space-y-1 p-0.5">${etiquetaParada}${meta}${enlace}</div>`)
        .addTo(layer);

      if (esMia) marker.setZIndexOffset(200);
    });

    if (vivienda) {
      puntos.push([vivienda.lat, vivienda.lng]);
      const dir = vivienda.direccion ? `<p class="text-xs text-tinta-2">${escaparHtml(vivienda.direccion)}</p>` : "";
      L.marker([vivienda.lat, vivienda.lng], { icon: iconoCasa() })
        .bindPopup(`<div class="space-y-1 p-0.5"><p class="text-xs font-semibold text-tinta">${escaparHtml(t("tuCasa"))}</p>${dir}</div>`)
        .addTo(layer);
    }

    if (puntos.length > 0) {
      const bounds = L.latLngBounds(puntos);
      boundsRutaRef.current = bounds;
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else {
      boundsRutaRef.current = null;
      map.fitBounds(BOUNDS_LEAFLET_LA_VEGA, { padding: [12, 12] });
    }
  }, [paradas, paradaDestacada, vivienda, t]);

  // Actualizar marcador de la guagua en vivo sin reiniciar el mapa ni el zoom.
  useEffect(() => {
    const map = mapaRef.current;
    if (!map) return;

    if (enCamino && guagua) {
      if (guaguaMarkerRef.current) {
        guaguaMarkerRef.current.setLatLng([guagua.lat, guagua.lng]);
      } else {
        guaguaMarkerRef.current = L.marker([guagua.lat, guagua.lng], {
          icon: iconoGuagua(),
          zIndexOffset: 500,
        })
          .bindPopup(`<p class="text-xs font-semibold text-tinta">${escaparHtml(t("guaguaAqui"))}</p>`)
          .addTo(map);
      }
    } else if (guaguaMarkerRef.current) {
      guaguaMarkerRef.current.remove();
      guaguaMarkerRef.current = null;
    }
  }, [enCamino, guagua, t]);

  const centrarRuta = () => {
    const map = mapaRef.current;
    if (!map) return;
    if (boundsRutaRef.current) {
      map.fitBounds(boundsRutaRef.current, { padding: [36, 36], maxZoom: 15 });
    } else {
      map.fitBounds(BOUNDS_LEAFLET_LA_VEGA, { padding: [12, 12] });
    }
  };

  return (
    <div className="space-y-2.5" role="region" aria-label={t("mapaAria")}>
      <div className="relative overflow-hidden rounded-card border border-linea bg-card shadow-card">
        <div ref={contenedorRef} className="h-[min(420px,65svh)] min-h-72 w-full" />

        <div className="pointer-events-none absolute top-3 left-3 z-[400]">
          <button
            type="button"
            onClick={() => setSatelite((v) => !v)}
            className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-control border border-linea bg-card px-3 text-xs font-medium text-tinta shadow-card transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-500"
          >
            <Layers className="size-4" aria-hidden />
            {satelite ? t("vistaMapa") : t("vistaSatelite")}
          </button>
        </div>

        <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => mapaRef.current?.zoomIn()}
              className={BOTON_MAPA}
              aria-label={t("acercar")}
              title={t("acercar")}
            >
              <Plus className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => mapaRef.current?.zoomOut()}
              className={BOTON_MAPA}
              aria-label={t("alejar")}
              title={t("alejar")}
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={centrarRuta}
              className={BOTON_MAPA}
              aria-label={t("verRuta")}
              title={t("verRuta")}
            >
              <LocateFixed className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-tinta-2">
        {paradaDestacada && (
          <span className="inline-flex items-center gap-1.5 font-medium text-marca-700">
            <span className="size-2.5 rounded-full bg-marca-500" />
            {t("tuParada", { parada: paradaDestacada })}
          </span>
        )}
        {vivienda && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-tinta" />
            {t("tuCasa")}
          </span>
        )}
        {enCamino && guagua && (
          <span className="inline-flex items-center gap-1.5 font-medium text-marca-700">
            <span className="size-2.5 animate-pulse rounded-full bg-marca-500" />
            {t("guaguaAqui")}
          </span>
        )}
      </div>
    </div>
  );
}
