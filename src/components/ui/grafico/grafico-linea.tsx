"use client";

import { useCallback, useMemo, useState } from "react";

import { cn } from "@/lib/utils";

import { ContenedorGrafico } from "./contenedor-grafico";
import { LienzoEcharts, echarts, type OpcionEcharts } from "./lienzo-echarts";
import {
  DURACION_ENTRADA,
  TONO,
  colorConOpacidad,
  colorParaCanvas,
  escaparHtmlTooltip,
  estiloTooltipBase,
  formatoCompactoEje,
  resolverColor,
  type TemaEcharts,
} from "./tema";
import { useMovimientoReducido } from "./use-movimiento-reducido";

export type SerieLinea = {
  clave: string;
  nombre: string;
  color?: string;
};

/**
 * Tendencia suave en spline cúbico (línea o área con desvanecido vertical),
 * puntero vertical limpio y globo flotante. Soporta una o varias series con
 * selector superior opcional (`alternarSeries`).
 */
export function GraficoLinea({
  datos,
  claveX,
  claveY,
  nombreSerie,
  series,
  etiqueta,
  vacio,
  area = false,
  color,
  dominio,
  marcas,
  referencia,
  altura = 220,
  formato = (n) => String(n),
  alternarSeries = false,
  etiquetaTodas = "Ambas",
}: {
  datos: readonly Record<string, string | number>[];
  claveX: string;
  claveY?: string;
  nombreSerie?: string;
  series?: readonly SerieLinea[];
  etiqueta: string;
  vacio: string;
  area?: boolean;
  color?: string;
  dominio?: readonly [number, number];
  marcas?: readonly number[];
  /** Límite de referencia dibujado a rayas. */
  referencia?: { valor: number; etiqueta: string };
  altura?: number;
  formato?: (valor: number) => string;
  /** Muestra botones tipo pastilla para alternar entre todas o cada serie. */
  alternarSeries?: boolean;
  etiquetaTodas?: string;
}) {
  const reducido = useMovimientoReducido();
  const [serieActiva, setSerieActiva] = useState<string>("__todas__");

  const listaSeries = useMemo<SerieLinea[]>(() => {
    if (series && series.length > 0) return [...series];
    if (claveY) return [{ clave: claveY, nombre: nombreSerie ?? etiqueta, color }];
    return [];
  }, [series, claveY, nombreSerie, etiqueta, color]);

  const seriesVisibles = useMemo(
    () =>
      serieActiva === "__todas__"
        ? listaSeries
        : listaSeries.filter((s) => s.clave === serieActiva),
    [listaSeries, serieActiva],
  );

  const construirOpcion = useCallback(
    (tema: TemaEcharts): OpcionEcharts => {
      const categorias = datos.map((d) => String(d[claveX] ?? ""));

      return {
        animation: !reducido,
        animationDuration: DURACION_ENTRADA,
        animationEasing: "cubicOut",
        grid: { top: 14, right: 12, left: 8, bottom: 4, containLabel: true },
        tooltip: {
          trigger: "axis",
          ...estiloTooltipBase(tema),
          axisPointer: {
            type: "line",
            lineStyle: { color: tema.linea, width: 1.5, type: "solid" },
          },
          formatter: (params: unknown) => {
            const lista = Array.isArray(params) ? params : [params];
            const primero = lista[0] as { axisValueLabel?: string } | undefined;
            const titulo = escaparHtmlTooltip(String(primero?.axisValueLabel ?? ""));
            const filas = lista
              .map((item) => {
                const p = item as { seriesName?: string; value?: unknown; color?: string };
                const val = typeof p.value === "number" ? formato(p.value) : "—";
                const col = typeof p.color === "string" ? p.color : colorParaCanvas(TONO.base);
                const nombreSerie = String(p.seriesName ?? "").trim();
                const etiquetaSerie = nombreSerie
                  ? `<span style="color:${tema.tinta2};">${escaparHtmlTooltip(nombreSerie)}:</span>`
                  : "";
                return `<div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
                  <span style="display:inline-block;width:8px;height:8px;border-radius:999px;background:${col};flex-shrink:0;"></span>
                  ${etiquetaSerie}
                  <strong style="color:${tema.tinta};font-variant-numeric:tabular-nums;">${escaparHtmlTooltip(val)}</strong>
                </div>`;
              })
              .join("");
            return `<div style="font-weight:600;margin-bottom:2px;">${titulo}</div>${filas}`;
          },
        },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: categorias,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: tema.tinta3,
            fontFamily: tema.fuente,
            fontSize: 11,
            margin: 12,
          },
        },
        yAxis: {
          type: "value",
          min: dominio ? dominio[0] : undefined,
          max: dominio ? dominio[1] : undefined,
          interval:
            marcas && marcas.length >= 2 ? Math.abs(marcas[1] - marcas[0]) : undefined,
          axisLine: { show: false },
          axisTick: { show: false },
          splitLine: {
            lineStyle: {
              color: colorConOpacidad(tema.linea, 0.7),
              type: "dashed",
            },
          },
          axisLabel: {
            color: tema.tinta3,
            fontFamily: tema.fuente,
            fontSize: 11,
            formatter: (v: number) =>
              dominio || marcas ? formato(v) : formatoCompactoEje(v),
          },
        },
        series: seriesVisibles.map((serie, idx) => {
          const indiceOriginal = listaSeries.findIndex((s) => s.clave === serie.clave);
          const colorToken = resolverColor(serie.color, indiceOriginal >= 0 ? indiceOriginal : idx);
          const trazo = colorParaCanvas(colorToken);

          return {
            name: serie.nombre,
            type: "line",
            smooth: 0.42,
            showSymbol: datos.length <= 3,
            symbol: "circle",
            symbolSize: 7,
            data: datos.map((d) => Number(d[serie.clave] ?? 0)),
            itemStyle: {
              color: trazo,
              borderColor: tema.card,
              borderWidth: 2,
            },
            lineStyle: {
              color: trazo,
              width: 2.5,
              cap: "round",
            },
            emphasis: {
              focus: "series",
              scale: true,
            },
            ...(area
              ? {
                  areaStyle: {
                    color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                      { offset: 0, color: colorConOpacidad(colorToken, 0.22) },
                      { offset: 1, color: colorConOpacidad(colorToken, 0.0) },
                    ]),
                  },
                }
              : {}),
            ...(referencia && idx === 0
              ? {
                  markLine: {
                    silent: true,
                    symbol: ["none", "none"],
                    lineStyle: {
                      color: colorParaCanvas(TONO.tinta),
                      type: "dashed",
                      opacity: 0.45,
                    },
                    label: {
                      formatter: referencia.etiqueta,
                      position: "insideEndBottom",
                      color: tema.tinta3,
                      fontSize: 10,
                    },
                    data: [{ yAxis: referencia.valor }],
                  },
                }
              : {}),
          };
        }),
      };
    },
    [
      datos,
      claveX,
      listaSeries,
      seriesVisibles,
      area,
      dominio,
      marcas,
      referencia,
      reducido,
      formato,
    ],
  );

  return (
    <div className="space-y-3">
      {alternarSeries && listaSeries.length > 1 && datos.length > 0 && (
        <div className="flex justify-end">
          <div className="inline-flex rounded-full border border-linea bg-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSerieActiva("__todas__")}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                serieActiva === "__todas__"
                  ? "bg-card text-tinta shadow-card"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              {etiquetaTodas}
            </button>
            {listaSeries.map((s) => (
              <button
                key={s.clave}
                type="button"
                onClick={() => setSerieActiva(s.clave)}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                  serieActiva === s.clave
                    ? "bg-card text-tinta shadow-card"
                    : "text-tinta-2 hover:text-tinta",
                )}
              >
                {s.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      <ContenedorGrafico
        etiqueta={etiqueta}
        vacio={vacio}
        hayDatos={datos.length > 0 && listaSeries.length > 0}
        altura={altura}
        leyenda={
          seriesVisibles.length > 1
            ? seriesVisibles.map((s, i) => ({
                nombre: s.nombre,
                color: resolverColor(s.color, i),
              }))
            : undefined
        }
        tabla={{
          columnas: [etiqueta, ...listaSeries.map((s) => s.nombre)],
          filas: datos.map((f) => [
            String(f[claveX]),
            ...listaSeries.map((s) => formato(Number(f[s.clave] ?? 0))),
          ]),
        }}
      >
        <LienzoEcharts construirOpcion={construirOpcion} />
      </ContenedorGrafico>
    </div>
  );
}
