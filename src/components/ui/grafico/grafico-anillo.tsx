"use client";

import { useCallback } from "react";

import { ContenedorGrafico } from "./contenedor-grafico";
import { LienzoEcharts, type OpcionEcharts } from "./lienzo-echarts";
import {
  DURACION_ENTRADA,
  colorParaCanvas,
  escaparHtmlTooltip,
  estiloTooltipBase,
  resolverColor,
  type TemaEcharts,
} from "./tema";
import { useMovimientoReducido } from "./use-movimiento-reducido";

export type PorcionAnillo = { nombre: string; valor: number; color?: string };

/**
 * Reparto en anillo limpio con separación entre porciones, esquinas suaves y
 * cifra central. Sincronizable con listas externas mediante `activo` y `alPasar`.
 */
export function GraficoAnillo({
  datos,
  etiqueta,
  vacio,
  centro,
  altura = 210,
  activo = null,
  alPasar,
  alPulsar,
  formato,
}: {
  datos: readonly PorcionAnillo[];
  etiqueta: string;
  vacio: string;
  centro?: { valor: React.ReactNode; etiqueta?: string };
  altura?: number;
  activo?: number | null;
  alPasar?: (indice: number | null) => void;
  /** Clic en una porción (drill-down de Reportes): la porción pulsada. */
  alPulsar?: (porcion: PorcionAnillo) => void;
  formato?: (valor: number) => string;
}) {
  const reducido = useMovimientoReducido();
  const porciones = datos.filter((p) => p.valor > 0);
  const hayDatos = porciones.length > 0;

  const construirOpcion = useCallback(
    (tema: TemaEcharts): OpcionEcharts => ({
      animation: !reducido,
      animationDuration: DURACION_ENTRADA,
      animationEasing: "cubicOut",
      tooltip: {
        trigger: "item",
        ...estiloTooltipBase(tema),
        formatter: (params: unknown) => {
          const p = params as {
            name?: string;
            value?: number;
            percent?: number;
            color?: string;
          };
          const val =
            typeof p.value === "number"
              ? formato
                ? formato(p.value)
                : String(p.value)
              : "—";
          const pct = typeof p.percent === "number" ? ` (${p.percent.toFixed(1)}%)` : "";
          const col = typeof p.color === "string" ? p.color : colorParaCanvas("var(--color-marca-500)");
          return `<div style="display:flex;align-items:center;gap:8px;">
            <span style="display:inline-block;width:8px;height:8px;border-radius:999px;background:${col};flex-shrink:0;"></span>
            <span style="color:${tema.tinta2};">${escaparHtmlTooltip(String(p.name ?? ""))}:</span>
            <strong style="color:${tema.tinta};font-variant-numeric:tabular-nums;">${escaparHtmlTooltip(val + pct)}</strong>
          </div>`;
        },
      },
      series: [
        {
          name: etiqueta,
          type: "pie",
          radius: ["66%", "90%"],
          center: ["50%", "50%"],
          padAngle: porciones.length > 1 ? 3 : 0,
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: {
            borderRadius: porciones.length > 1 ? 7 : 0,
            borderColor: tema.card,
            borderWidth: porciones.length > 1 ? 2 : 0,
          },
          emphasis: {
            scale: true,
            scaleSize: 4,
          },
          data: porciones.map((p, i) => ({
            name: p.nombre,
            value: p.valor,
            itemStyle: {
              color: colorParaCanvas(resolverColor(p.color, i)),
              opacity: activo !== null && activo !== i ? 0.35 : 1,
            },
          })),
        },
      ],
    }),
    [porciones, etiqueta, activo, formato, reducido],
  );

  return (
    <div className="relative">
      <ContenedorGrafico
        etiqueta={etiqueta}
        vacio={vacio}
        hayDatos={hayDatos}
        altura={altura}
        tabla={{
          columnas: [etiqueta],
          filas: porciones.map((p) => [`${p.nombre}: ${formato ? formato(p.valor) : p.valor}`]),
        }}
      >
        <LienzoEcharts
          construirOpcion={construirOpcion}
          onHoverIndex={alPasar}
          onClickIndex={alPulsar ? (i) => porciones[i] && alPulsar(porciones[i]) : undefined}
        />
      </ContenedorGrafico>

      {hayDatos && centro && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span
            className={
              altura <= 170
                ? "text-xl leading-none font-semibold tracking-tight text-tinta tabular-nums"
                : "text-[26px] leading-none font-semibold tracking-tight text-tinta tabular-nums"
            }
          >
            {centro.valor}
          </span>
          {centro.etiqueta && <span className="texto-meta mt-1.5">{centro.etiqueta}</span>}
        </div>
      )}
    </div>
  );
}
