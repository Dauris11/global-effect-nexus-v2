"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { Bus, Home } from "@/components/ui/icon";
import type { TransporteParada } from "@/lib/transporte";
import { cn } from "@/lib/utils";

/**
 * Mapa propio de la ruta, dibujado en SVG, como el seguimiento de un pedido (decisión del usuario, 21 dic
 * 2026). No usa teselas: las coordenadas de las paradas son aproximadas (0127) y sobre un mapa de calles la
 * guagua saldría fuera de la carretera; aquí la ruta es una línea suave entre paradas y la guagua siempre
 * va SOBRE ella. La posición real del GPS se proyecta al tramo más cercano y se anima hasta ahí.
 */

const ANCHO = 360;
const ALTO = 240;
const MARGEN = 28;

type Punto = { x: number; y: number };

/** Equirrectangular con el coseno de la latitud: a esta escala (unos 20 km) no hace falta más. */
function proyector(puntos: { lat: number; lng: number }[]) {
  const lats = puntos.map((p) => p.lat);
  const lngs = puntos.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const anchoGeo = Math.max((maxLng - minLng) * k, 1e-6);
  const altoGeo = Math.max(maxLat - minLat, 1e-6);
  const escala = Math.min((ANCHO - 2 * MARGEN) / anchoGeo, (ALTO - 2 * MARGEN) / altoGeo);
  const dx = (ANCHO - anchoGeo * escala) / 2;
  const dy = (ALTO - altoGeo * escala) / 2;

  return (lat: number, lng: number): Punto => ({
    x: dx + (lng - minLng) * k * escala,
    y: dy + (maxLat - lat) * escala,
  });
}

/** Catmull-Rom a Bézier: una curva que pasa por todas las paradas sin picos. */
function tramos(p: Punto[]): [Punto, Punto, Punto, Punto][] {
  const lista: [Punto, Punto, Punto, Punto][] = [];

  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] ?? p2;
    lista.push([
      p1,
      { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2,
    ]);
  }

  return lista;
}

function trazo(t: [Punto, Punto, Punto, Punto][]): string {
  if (t.length === 0) return "";

  return t.reduce(
    (d, [, c1, c2, b]) => `${d} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`,
    `M ${t[0][0].x} ${t[0][0].y}`,
  );
}

/** La curva en puntos con su distancia acumulada: así la guagua se ubica sin leer el SVG del DOM. */
function muestrear(t: [Punto, Punto, Punto, Punto][]): { p: Punto; s: number }[] {
  const salida: { p: Punto; s: number }[] = [];
  let s = 0;

  t.forEach(([a, c1, c2, b], i) => {
    for (let k = i === 0 ? 0 : 1; k <= 24; k++) {
      const u = k / 24;
      const v = 1 - u;
      const p = {
        x: v * v * v * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * b.x,
        y: v * v * v * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * b.y,
      };
      const previo = salida[salida.length - 1];
      if (previo) s += Math.hypot(p.x - previo.p.x, p.y - previo.p.y);
      salida.push({ p, s });
    }
  });

  return salida;
}

/** Punto de la curva a una fracción (0–1) de su largo. */
function puntoEn(muestras: { p: Punto; s: number }[], fraccion: number): Punto | null {
  const total = muestras[muestras.length - 1]?.s ?? 0;
  if (!total) return null;
  const meta = fraccion * total;
  const i = Math.max(1, muestras.findIndex((m) => m.s >= meta));
  const [a, b] = [muestras[i - 1], muestras[i] ?? muestras[i - 1]];
  const u = b.s === a.s ? 0 : (meta - a.s) / (b.s - a.s);

  return { x: a.p.x + (b.p.x - a.p.x) * u, y: a.p.y + (b.p.y - a.p.y) * u };
}

/** Fracción (0–1) del recorrido en la que cae un punto: tramo más cercano entre paradas. */
function fraccionEnRuta(p: Punto, paradas: Punto[]): number {
  let mejor = { dist: Infinity, i: 0, t: 0 };

  for (let i = 0; i < paradas.length - 1; i++) {
    const a = paradas[i];
    const b = paradas[i + 1];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy || 1)));
    const dist = Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y);
    if (dist < mejor.dist) mejor = { dist, i, t };
  }

  return (mejor.i + mejor.t) / Math.max(paradas.length - 1, 1);
}

export function MapaRutaNativo({
  paradas,
  guagua,
  enCamino,
  paradaDestacada,
  vivienda,
}: {
  paradas: readonly TransporteParada[];
  /** Posición GPS de la guagua (si el viaje va en curso y el chofer la transmite). */
  guagua: { lat: number; lng: number } | null;
  enCamino: boolean;
  /** Nombre de la parada del estudiante, para resaltarla. */
  paradaDestacada?: string | null;
  vivienda?: { lat: number; lng: number } | null;
}) {
  const t = useTranslations("transport.seguimiento");
  const [avance, setAvance] = useState(0);

  const { puntos, d, muestras, casa } = useMemo(() => {
    const todos = [...paradas, ...(vivienda ? [vivienda] : [])];
    const proyectar = proyector(todos.length > 0 ? todos : [{ lat: 0, lng: 0 }]);
    const pts = paradas.map((p) => proyectar(p.lat, p.lng));
    const t = tramos(pts);

    return { puntos: pts, d: trazo(t), muestras: muestrear(t), casa: vivienda ? proyectar(vivienda.lat, vivienda.lng) : null };
  }, [paradas, vivienda]);
  const largo = muestras[muestras.length - 1]?.s ?? 0;

  const objetivo = useMemo(() => {
    if (!guagua || puntos.length < 2) return null;
    const proyectar = proyector([...paradas, ...(vivienda ? [vivienda] : [])]);

    return fraccionEnRuta(proyectar(guagua.lat, guagua.lng), puntos);
  }, [guagua, puntos, paradas, vivienda]);

  // La guagua se desliza hasta su nueva posición en vez de saltar; sin animación si la persona la pidió así.
  useEffect(() => {
    if (objetivo === null) return;
    // Con movimiento reducido el paso es 1: llega de una vez en el primer cuadro.
    const factor = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0.08;
    let cuadro = 0;
    const paso = () => {
      setAvance((actual) => {
        const siguiente = actual + (objetivo - actual) * factor;
        if (Math.abs(objetivo - siguiente) > 0.0005) cuadro = requestAnimationFrame(paso);
        return Math.abs(objetivo - siguiente) > 0.0005 ? siguiente : objetivo;
      });
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [objetivo]);

  const enRuta = enCamino && objetivo !== null && largo > 0;
  const posGuagua = enRuta ? puntoEn(muestras, avance) : null;
  const destacada = paradas.findIndex((p) => p.nombre === paradaDestacada);
  const conEtiqueta = (i: number) => i === 0 || i === paradas.length - 1 || i === destacada;

  return (
    <div className="relative overflow-hidden rounded-card border border-linea bg-marca-50/40">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="block h-auto w-full" role="img" aria-label={t("mapaAria")}>
        <path d={d} className="fill-none stroke-marca-100" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
        <path d={d} className="fill-none stroke-marca-300" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        {enRuta && (
          <path
            d={d}
            className="fill-none stroke-marca-600"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={`${avance * largo} ${largo}`}
          />
        )}

        {puntos.map((p, i) => {
          const pasada = enRuta && i / Math.max(paradas.length - 1, 1) <= avance;
          const mia = i === destacada;

          return (
            <g key={paradas[i].id}>
              <title>{paradas[i].nombre}</title>
              <circle
                cx={p.x}
                cy={p.y}
                r={mia ? 7 : 4.5}
                className={cn(pasada || mia ? "fill-marca-600" : "fill-white", "stroke-marca-600")}
                strokeWidth={2}
              />
              {conEtiqueta(i) && (
                <text
                  x={p.x}
                  y={p.y - 11}
                  textAnchor={p.x < ANCHO * 0.2 ? "start" : p.x > ANCHO * 0.8 ? "end" : "middle"}
                  className={cn("fill-tinta text-[10px]", mia && "font-semibold")}
                >
                  {mia ? t("tuParada", { parada: paradas[i].nombre }) : paradas[i].nombre}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {casa && (
        <span
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white p-1 text-tinta-2 shadow-card"
          style={{ left: `${(casa.x / ANCHO) * 100}%`, top: `${(casa.y / ALTO) * 100}%` }}
          title={t("tuCasa")}
        >
          <Home className="size-3.5" aria-hidden />
        </span>
      )}

      {posGuagua && (
        <span
          className="absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-marca-500 text-white shadow-elevada ring-4 ring-white"
          style={{ left: `${(posGuagua.x / ANCHO) * 100}%`, top: `${(posGuagua.y / ALTO) * 100}%` }}
          aria-label={t("guaguaAqui")}
        >
          <Bus className="size-4" aria-hidden />
        </span>
      )}
    </div>
  );
}
