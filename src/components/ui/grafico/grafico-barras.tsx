"use client";

import { useCallback } from "react";

import { ContenedorGrafico } from "./contenedor-grafico";
import { LienzoEcharts, type OpcionEcharts } from "./lienzo-echarts";
import {
  DURACION_ENTRADA,
  acortar,
  colorConOpacidad,
  colorParaCanvas,
  escaparHtmlTooltip,
  estiloTooltipBase,
  formatoCompactoEje,
  resolverColor,
  type TemaEcharts,
} from "./tema";
import { useMovimientoReducido } from "./use-movimiento-reducido";

export type SerieBarras = {
  /** Campo de cada fila que trae el valor. */
  clave: string;
  /** Nombre ya traducido: sale en el globo y en la leyenda. */
  nombre: string;
  color?: string;
};

/**
 * Barras limpias en columnas (`columnas`) o en filas horizontales (`filas`)
 * con remates redondeados, eje discreto y globo flotante.
 */
export function GraficoBarras({
  datos,
  claveX,
  nombreEjeX,
  series,
  etiqueta,
  vacio,
  orientacion = "columnas",
  altura,
  dominio,
  formato = (n) => String(n),
  formatoX,
  colorFila,
  radioEje = 136,
}: {
  datos: readonly Record<string, string | number>[];
  /** Campo de cada fila que trae la categoría (eje de nombres). */
  claveX: string;
  /** Encabezado de la categoría en la tabla alternativa, ya traducido. */
  nombreEjeX?: string;
  series: readonly SerieBarras[];
  etiqueta: string;
  vacio: string;
  orientacion?: "columnas" | "filas";
  altura?: number;
  dominio?: readonly [number, number];
  formato?: (valor: number) => string;
  formatoX?: (valor: string) => string;
  colorFila?: (fila: Record<string, string | number>, indice: number) => string;
  /** Ancho reservado a los nombres en `filas`. */
  radioEje?: number;
}) {
  const reducido = useMovimientoReducido();
  const enFilas = orientacion === "filas";
  const alto =
    altura ?? (enFilas ? Math.max(168, datos.length * (series.length > 1 ? 58 : 42) + 32) : 230);
  const hayDatos = datos.some((fila) => series.some((s) => Number(fila[s.clave]) > 0));

  const construirOpcion = useCallback(
    (tema: TemaEcharts): OpcionEcharts => {
      const categoriasOriginales = datos.map((d) => String(d[claveX] ?? ""));
      // En filas invertimos para que el valor más alto quede arriba en el canvas.
      const filasOrden = enFilas ? [...datos].reverse() : [...datos];
      const categorias = filasOrden.map((d) => {
        const crudo = String(d[claveX] ?? "");
        return formatoX ? formatoX(crudo) : crudo;
      });

      const ejeCategoria = {
        type: "category" as const,
        data: categorias,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: tema.tinta2,
          fontFamily: tema.fuente,
          fontSize: 11.5,
          margin: 10,
          ...(enFilas
            ? {
                width: radioEje - 10,
                overflow: "truncate" as const,
              }
            : {
                formatter: (v: string) => (v.length > 16 ? acortar(v, 15) : v),
              }),
        },
      };

      const ejeValor = {
        type: "value" as const,
        min: dominio ? dominio[0] : 0,
        max: dominio ? dominio[1] : undefined,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: {
          show: true,
          lineStyle: {
            color: colorConOpacidad(tema.linea, 0.75),
            type: "dashed" as const,
          },
        },
        axisLabel: {
          color: tema.tinta3,
          fontFamily: tema.fuente,
          fontSize: 11,
          formatter: (v: number) => (dominio ? formato(v) : formatoCompactoEje(v)),
        },
      };

      return {
        animation: !reducido,
        animationDuration: DURACION_ENTRADA,
        animationEasing: "cubicOut",
        grid: enFilas
          ? { top: 8, right: 18, left: 8, bottom: 6, containLabel: true }
          : { top: 16, right: 12, left: 8, bottom: 6, containLabel: true },
        tooltip: {
          trigger: "axis",
          ...estiloTooltipBase(tema),
          axisPointer: {
            type: "shadow",
            shadowStyle: { color: colorConOpacidad(tema.linea, 0.35) },
          },
          formatter: (params: unknown) => {
            const lista = Array.isArray(params) ? params : [params];
            const primero = lista[0] as { dataIndex?: number; axisValueLabel?: string } | undefined;
            const filaOrigen =
              typeof primero?.dataIndex === "number" ? filasOrden[primero.dataIndex] : undefined;
            const tituloCrudo = filaOrigen
              ? String(filaOrigen[claveX] ?? "")
              : String(primero?.axisValueLabel ?? "");
            const filas = lista
              .map((item) => {
                const p = item as { seriesName?: string; value?: unknown; color?: string };
                const val = typeof p.value === "number" ? formato(p.value) : "—";
                const col =
                  typeof p.color === "string" ? p.color : colorParaCanvas("var(--color-marca-500)");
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
            return `<div style="font-weight:600;margin-bottom:2px;">${escaparHtmlTooltip(tituloCrudo)}</div>${filas}`;
          },
        },
        xAxis: enFilas ? ejeValor : ejeCategoria,
        yAxis: enFilas ? ejeCategoria : ejeValor,
        series: series.map((serie, idxSerie) => ({
          name: serie.nombre,
          type: "bar",
          barMaxWidth: enFilas ? 14 : series.length > 1 ? 16 : 26,
          barGap: "26%",
          itemStyle: {
            color: colorParaCanvas(resolverColor(serie.color, idxSerie)),
            borderRadius: enFilas ? [0, 7, 7, 0] : [7, 7, 0, 0],
          },
          emphasis: {
            focus: "series",
          },
          data: filasOrden.map((fila, indiceOrdenado) => {
            const valor = Number(fila[serie.clave] ?? 0);
            const indiceReal = enFilas ? filasOrden.length - 1 - indiceOrdenado : indiceOrdenado;
            const colorPersonalizado = colorFila
              ? colorParaCanvas(resolverColor(colorFila(fila, indiceReal), idxSerie))
              : undefined;
            return colorPersonalizado
              ? { value: valor, itemStyle: { color: colorPersonalizado } }
              : valor;
          }),
        })),
        aria: { label: categoriasOriginales.join(", ") },
      };
    },
    [datos, claveX, series, enFilas, dominio, formato, formatoX, colorFila, radioEje, reducido],
  );

  return (
    <ContenedorGrafico
      etiqueta={etiqueta}
      vacio={vacio}
      hayDatos={hayDatos}
      altura={alto}
      leyenda={
        series.length > 1
          ? series.map((s, i) => ({ nombre: s.nombre, color: resolverColor(s.color, i) }))
          : undefined
      }
      tabla={{
        columnas: [nombreEjeX ?? etiqueta, ...series.map((s) => s.nombre)],
        filas: datos.map((fila) => [
          String(fila[claveX]),
          ...series.map((s) => formato(Number(fila[s.clave]))),
        ]),
      }}
    >
      <LienzoEcharts construirOpcion={construirOpcion} />
    </ContenedorGrafico>
  );
}
