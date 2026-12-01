"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GraficoAnillo,
  GraficoBarras,
  GraficoLinea,
  LeyendaGrafico,
  TONO,
} from "@/components/ui/grafico";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { cn } from "@/lib/utils";
import type {
  ComparativaPresupuestoArea,
  ConcentracionCuentaContable,
  PanelGraficoContable,
  SerieMensualContable,
} from "@/server/contabilidad/reportes/consultas";

const fmtDop = (n: number) => formatearMonto(n, "DOP");

const fmtCorto = (n: number) => {
  const abs = Math.abs(n);
  const signo = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${signo}RD$ ${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${signo}RD$ ${(abs / 1_000).toFixed(0)}k`;
  return `${signo}RD$ ${Math.round(abs)}`;
};

/** Comparativa mensual de ingresos vs gastos (barras agrupadas o curva suave). */
export function TarjetaGraficoMensualIngresoGasto({
  porMes,
  altura = 250,
  className,
}: {
  porMes: readonly SerieMensualContable[];
  altura?: number;
  className?: string;
}) {
  const t = useTranslations("contab.reportesFinancieros.graficos");
  const idioma = useLocale() === "en" ? "en" : "es";
  const [vistaMensual, setVistaMensual] = useState<"barras" | "tendencia">("barras");

  const mesesEtiquetas = useMemo(() => {
    const formateador = new Intl.DateTimeFormat(idioma, { month: "short", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, idx) =>
      formateador.format(new Date(Date.UTC(2026, idx, 1))).replace(".", ""),
    );
  }, [idioma]);

  const datosMensuales = useMemo(
    () =>
      porMes.map((m) => ({
        mes: mesesEtiquetas[m.mes - 1] ?? String(m.mes),
        ingreso: m.ingreso,
        gasto: m.gasto,
      })),
    [porMes, mesesEtiquetas],
  );

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>{t("mensualTitle")}</CardTitle>
            <p className="text-meta mt-0.5">{t("mensualSubtitle")}</p>
          </div>
          <div className="inline-flex rounded-full border border-linea bg-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setVistaMensual("barras")}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                vistaMensual === "barras"
                  ? "bg-card text-tinta shadow-card"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              {t("vistaBarras")}
            </button>
            <button
              type="button"
              onClick={() => setVistaMensual("tendencia")}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                vistaMensual === "tendencia"
                  ? "bg-card text-tinta shadow-card"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              {t("vistaTendencia")}
            </button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {vistaMensual === "barras" ? (
          <GraficoBarras
            datos={datosMensuales}
            claveX="mes"
            nombreEjeX={t("mesColumna")}
            series={[
              { clave: "ingreso", nombre: t("ingreso"), color: TONO.ingreso },
              { clave: "gasto", nombre: t("gasto"), color: TONO.gasto },
            ]}
            etiqueta={t("mensualTitle")}
            vacio={t("vacio")}
            altura={altura}
            formato={fmtDop}
          />
        ) : (
          <GraficoLinea
            datos={datosMensuales}
            claveX="mes"
            series={[
              { clave: "ingreso", nombre: t("ingreso"), color: TONO.ingreso },
              { clave: "gasto", nombre: t("gasto"), color: TONO.gasto },
            ]}
            etiqueta={t("mensualTitle")}
            vacio={t("vacio")}
            area
            alternarSeries
            etiquetaTodas={t("ambas")}
            altura={altura}
            formato={fmtDop}
          />
        )}
      </CardContent>
    </Card>
  );
}

/** Gráfico general acumulado de ingreso vs gasto en anillo con resultado neto. */
export function TarjetaGraficoGeneralIngresoGasto({
  totalIngresos,
  totalGastos,
  resultadoNeto,
  className,
}: {
  totalIngresos: number;
  totalGastos: number;
  resultadoNeto: number;
  className?: string;
}) {
  const t = useTranslations("contab.reportesFinancieros.graficos");
  const [anilloActivo, setAnilloActivo] = useState<number | null>(null);

  const porciones = useMemo(
    () => [
      { nombre: t("ingreso"), valor: Math.max(0, totalIngresos), color: TONO.ingreso },
      { nombre: t("gasto"), valor: Math.max(0, totalGastos), color: TONO.gasto },
    ],
    [totalIngresos, totalGastos, t],
  );

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <CardTitle>{t("generalTitle")}</CardTitle>
        <p className="text-meta mt-0.5">{t("generalSubtitle")}</p>
      </CardHeader>
      <CardContent>
        <GraficoAnillo
          datos={porciones}
          etiqueta={t("generalTitle")}
          vacio={t("vacio")}
          centro={{
            valor: fmtCorto(resultadoNeto),
            etiqueta: t("neto"),
          }}
          altura={200}
          activo={anilloActivo}
          alPasar={setAnilloActivo}
          formato={fmtDop}
        />
        <LeyendaGrafico
          enLista
          items={[
            { nombre: t("ingreso"), valor: fmtDop(totalIngresos), color: TONO.ingreso },
            { nombre: t("gasto"), valor: fmtDop(totalGastos), color: TONO.gasto },
          ]}
          className="mt-3"
        />
      </CardContent>
    </Card>
  );
}

/** Comparativa presupuesto vs ejecutado por área para gastos o ingresos. */
export function TarjetaGraficoPresupuestoVsEjecutado({
  categoria,
  presupuestoTitulo,
  areas,
  totalPresupuestado,
  totalEjecutado,
  altura,
  className,
}: {
  categoria: "gasto" | "ingreso";
  presupuestoTitulo: string | null;
  areas: readonly ComparativaPresupuestoArea[];
  totalPresupuestado: number;
  totalEjecutado: number;
  altura?: number;
  className?: string;
}) {
  const t = useTranslations("contab.reportesFinancieros.graficos");
  const esGasto = categoria === "gasto";
  const titulo = esGasto ? t("gastosPresupuestoTitle") : t("ingresosPresupuestoTitle");
  const subtitulo = presupuestoTitulo
    ? esGasto
      ? t("gastosPresupuestoSubtitle", { presupuesto: presupuestoTitulo })
      : t("ingresosPresupuestoSubtitle", { presupuesto: presupuestoTitulo })
    : t("sinPresupuesto");

  const visibles = useMemo(() => {
    const conMovimiento = areas.filter((a) => a.presupuestado > 0 || a.ejecutado > 0);
    return conMovimiento.length > 0 ? conMovimiento : areas;
  }, [areas]);

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>{titulo}</CardTitle>
            <p className="text-meta mt-0.5">{subtitulo}</p>
          </div>
          <div className="text-right text-xs tabular-nums">
            <p className="text-tinta-2">
              {t("presupuestado")}:{" "}
              <strong className="text-tinta">{fmtDop(totalPresupuestado)}</strong>
            </p>
            <p className="text-tinta-2">
              {t("ejecutado")}:{" "}
              <strong className="text-tinta">{fmtDop(totalEjecutado)}</strong>
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <GraficoBarras
          datos={visibles}
          claveX="area"
          nombreEjeX={t("areaColumna")}
          series={[
            { clave: "presupuestado", nombre: t("presupuestado"), color: TONO.presupuesto },
            {
              clave: "ejecutado",
              nombre: t("ejecutado"),
              color: esGasto ? TONO.gasto : TONO.ingreso,
            },
          ]}
          etiqueta={titulo}
          vacio={t("vacio")}
          orientacion="filas"
          altura={altura}
          radioEje={150}
          formato={fmtDop}
        />
      </CardContent>
    </Card>
  );
}

/** Concentración de gastos o ingresos por cuenta contable (solo nombre, sin código). */
export function TarjetaGraficoConcentracionCuenta({
  categoria,
  cuentas,
  altura,
  className,
}: {
  categoria: "gasto" | "ingreso";
  cuentas: readonly ConcentracionCuentaContable[];
  altura?: number;
  className?: string;
}) {
  const t = useTranslations("contab.reportesFinancieros.graficos");
  const esGasto = categoria === "gasto";
  const titulo = esGasto ? t("concentracionGastosTitle") : t("concentracionIngresosTitle");
  const subtitulo = esGasto
    ? t("concentracionGastosSubtitle")
    : t("concentracionIngresosSubtitle");

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <CardTitle>{titulo}</CardTitle>
        <p className="text-meta mt-0.5">{subtitulo}</p>
      </CardHeader>
      <CardContent>
        <GraficoBarras
          datos={cuentas}
          claveX="nombre"
          nombreEjeX={t("cuentaColumna")}
          series={[
            {
              clave: "monto",
              nombre: esGasto ? t("gasto") : t("ingreso"),
              color: esGasto ? TONO.gasto : TONO.ingreso,
            },
          ]}
          etiqueta={titulo}
          vacio={t("vacio")}
          orientacion="filas"
          altura={altura}
          radioEje={175}
          formato={fmtDop}
        />
      </CardContent>
    </Card>
  );
}

/**
 * Panel ejecutivo de los 6 gráficos contables sobre ECharts:
 *   1. General: Ingreso vs Gasto (anillo + balance neto)
 *   2. Mensual: Ingreso vs Gasto por mes (barras agrupadas o curva suave)
 *   3. Gastos: Presupuesto vs Ejecutado
 *   4. Ingresos: Presupuesto vs Ejecutado
 *   5. Concentración de gastos por cuenta contable (solo nombres)
 *   6. Concentración de ingresos por cuenta contable (solo nombres)
 */
export function PanelGraficosContabilidad({
  datos,
}: {
  datos: PanelGraficoContable;
}) {
  const t = useTranslations("contab.reportesFinancieros.graficos");

  return (
    <section className="space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-section font-semibold text-tinta">
          {t("tituloPanel", { anio: String(datos.anio) })}
        </h2>
        <p className="text-meta">{t("subtituloPanel")}</p>
      </div>

      {/* Fila 1: Ingreso vs Gasto (mensual con barras/tendencia + general en anillo) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <TarjetaGraficoMensualIngresoGasto porMes={datos.porMes} className="lg:col-span-8" />
        <TarjetaGraficoGeneralIngresoGasto
          totalIngresos={datos.totalIngresos}
          totalGastos={datos.totalGastos}
          resultadoNeto={datos.resultadoNeto}
          className="lg:col-span-4"
        />
      </div>

      {/* Fila 2: Presupuesto vs Ejecutado (Gastos e Ingresos) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TarjetaGraficoPresupuestoVsEjecutado
          categoria="gasto"
          presupuestoTitulo={datos.presupuestoTitulo}
          areas={datos.gastosPresupuesto.areas}
          totalPresupuestado={datos.gastosPresupuesto.totalPresupuestado}
          totalEjecutado={datos.gastosPresupuesto.totalEjecutado}
        />
        <TarjetaGraficoPresupuestoVsEjecutado
          categoria="ingreso"
          presupuestoTitulo={datos.presupuestoTitulo}
          areas={datos.ingresosPresupuesto.areas}
          totalPresupuestado={datos.ingresosPresupuesto.totalPresupuestado}
          totalEjecutado={datos.ingresosPresupuesto.totalEjecutado}
        />
      </div>

      {/* Fila 3: Concentración por cuenta contable (solo nombres, sin códigos) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TarjetaGraficoConcentracionCuenta categoria="gasto" cuentas={datos.concentracionGastos} />
        <TarjetaGraficoConcentracionCuenta
          categoria="ingreso"
          cuentas={datos.concentracionIngresos}
        />
      </div>
    </section>
  );
}
