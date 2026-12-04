"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

import { leerTemaEcharts, type TemaEcharts } from "./tema";

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

export type OpcionEcharts = echarts.EChartsCoreOption;
type OpcionFn = (tema: TemaEcharts) => OpcionEcharts;

/**
 * Lienzo Canvas de Apache ECharts con redimensionado automático (`ResizeObserver`)
 * y sincronización en vivo con modo claro/oscuro y acento del sistema.
 */
export function LienzoEcharts({
  construirOpcion,
  onHoverIndex,
  onClickIndex,
  className,
}: {
  construirOpcion: OpcionFn;
  onHoverIndex?: (indice: number | null) => void;
  /** Clic en una barra o porción (ronda 4: drill-down de Reportes). Recibe el `dataIndex` de ECharts. */
  onClickIndex?: (indice: number) => void;
  className?: string;
}) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const instanciaRef = useRef<echarts.ECharts | null>(null);
  const [tickTema, setTickTema] = useState(0);

  // Escucha cambios en `.dark` o atributos de tema sobre `<html>`.
  useEffect(() => {
    const raiz = document.documentElement;
    const observador = new MutationObserver(() => setTickTema((v) => v + 1));
    observador.observe(raiz, {
      attributes: true,
      attributeFilter: ["class", "style", "data-acento", "data-accent", "data-theme"],
    });
    return () => observador.disconnect();
  }, []);

  // Inicializa ECharts y ResizeObserver.
  useEffect(() => {
    const el = contenedorRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    instanciaRef.current = chart;

    const ro = new ResizeObserver(() => {
      if (!chart.isDisposed()) chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      if (!chart.isDisposed()) chart.dispose();
      instanciaRef.current = null;
    };
  }, []);

  // Aplica opciones actualizadas y eventos de interacción.
  useEffect(() => {
    const chart = instanciaRef.current;
    if (!chart || chart.isDisposed()) return;

    const tema = leerTemaEcharts();
    chart.setOption(construirOpcion(tema), { notMerge: true });

    const handleOver = (params: { dataIndex?: number }) => {
      if (typeof params.dataIndex === "number") onHoverIndex?.(params.dataIndex);
    };
    const handleOut = () => onHoverIndex?.(null);
    const handleClick = (params: { dataIndex?: number }) => {
      if (typeof params.dataIndex === "number") onClickIndex?.(params.dataIndex);
    };

    if (onHoverIndex) {
      chart.on("mouseover", handleOver);
      chart.on("mouseout", handleOut);
    }
    if (onClickIndex) chart.on("click", handleClick);

    return () => {
      if (!chart.isDisposed()) {
        chart.off("mouseover", handleOver);
        chart.off("mouseout", handleOut);
        chart.off("click", handleClick);
      }
    };
  }, [construirOpcion, onHoverIndex, onClickIndex, tickTema]);

  return <div ref={contenedorRef} className={className ?? "h-full w-full"} />;
}

export { echarts };
