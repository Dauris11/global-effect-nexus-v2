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
import type { PanelGraficoContable } from "@/server/contabilidad/reportes/consultas";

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
  const idioma = useLocale() === "en" ? "en" : "es";
  const [vistaMensual, setVistaMensual] = useState<"barras" | "tendencia">("barras");
  const [anilloActivo, setAnilloActivo] = useState<number | null>(null);

  const fmtDop = (n: number) => formatearMonto(n, "DOP");
  const fmtCorto = (n: number) => {
    const abs = Math.abs(n);
    const signo = n < 0 ? "-" : "";
    if (abs >= 1_000_000) return `${signo}RD$ ${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${signo}RD$ ${(abs / 1_000).toFixed(0)}k`;
    return `${signo}RD$ ${Math.round(abs)}`;
  };

  const mesesEtiquetas = useMemo(() => {
    const formateador = new Intl.DateTimeFormat(idioma, { month: "short", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, idx) =>
      formateador.format(new Date(Date.UTC(2026, idx, 1))).replace(".", ""),
    );
  }, [idioma]);

  const datosMensuales = useMemo(
    () =>
      datos.porMes.map((m) => ({
        mes: mesesEtiquetas[m.mes - 1] ?? String(m.mes),
        ingreso: m.ingreso,
        gasto: m.gasto,
      })),
    [datos.porMes, mesesEtiquetas],
  );

  const generalPorciones = useMemo(
    () => [
      { nombre: t("ingreso"), valor: Math.max(0, datos.totalIngresos), color: TONO.ingreso },
      { nombre: t("gasto"), valor: Math.max(0, datos.totalGastos), color: TONO.gasto },
    ],
    [datos.totalIngresos, datos.totalGastos, t],
  );

  const gastosPresupuestoAreas = useMemo(() => {
    const conMovimiento = datos.gastosPresupuesto.areas.filter(
      (a) => a.presupuestado > 0 || a.ejecutado > 0,
    );
    return conMovimiento.length > 0 ? conMovimiento : datos.gastosPresupuesto.areas;
  }, [datos.gastosPresupuesto.areas]);

  const ingresosPresupuestoAreas = useMemo(() => {
    const conMovimiento = datos.ingresosPresupuesto.areas.filter(
      (a) => a.presupuestado > 0 || a.ejecutado > 0,
    );
    return conMovimiento.length > 0 ? conMovimiento : datos.ingresosPresupuesto.areas;
  }, [datos.ingresosPresupuesto.areas]);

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
        <Card className="lg:col-span-8">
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
                altura={250}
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
                altura={250}
                formato={fmtDop}
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle>{t("generalTitle")}</CardTitle>
            <p className="text-meta mt-0.5">{t("generalSubtitle")}</p>
          </CardHeader>
          <CardContent>
            <GraficoAnillo
              datos={generalPorciones}
              etiqueta={t("generalTitle")}
              vacio={t("vacio")}
              centro={{
                valor: fmtCorto(datos.resultadoNeto),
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
                {
                  nombre: t("ingreso"),
                  valor: fmtDop(datos.totalIngresos),
                  color: TONO.ingreso,
                },
                {
                  nombre: t("gasto"),
                  valor: fmtDop(datos.totalGastos),
                  color: TONO.gasto,
                },
              ]}
              className="mt-3"
            />
          </CardContent>
        </Card>
      </div>

      {/* Fila 2: Presupuesto vs Ejecutado (Gastos e Ingresos) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>{t("gastosPresupuestoTitle")}</CardTitle>
                <p className="text-meta mt-0.5">
                  {datos.presupuestoTitulo
                    ? t("gastosPresupuestoSubtitle", { presupuesto: datos.presupuestoTitulo })
                    : t("sinPresupuesto")}
                </p>
              </div>
              <div className="text-right text-xs tabular-nums">
                <p className="text-tinta-2">
                  {t("presupuestado")}:{" "}
                  <strong className="text-tinta">{fmtDop(datos.gastosPresupuesto.totalPresupuestado)}</strong>
                </p>
                <p className="text-tinta-2">
                  {t("ejecutado")}:{" "}
                  <strong className="text-tinta">{fmtDop(datos.gastosPresupuesto.totalEjecutado)}</strong>
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={gastosPresupuestoAreas}
              claveX="area"
              nombreEjeX={t("areaColumna")}
              series={[
                { clave: "presupuestado", nombre: t("presupuestado"), color: TONO.presupuesto },
                { clave: "ejecutado", nombre: t("ejecutado"), color: TONO.gasto },
              ]}
              etiqueta={t("gastosPresupuestoTitle")}
              vacio={t("vacio")}
              orientacion="filas"
              radioEje={150}
              formato={fmtDop}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>{t("ingresosPresupuestoTitle")}</CardTitle>
                <p className="text-meta mt-0.5">
                  {datos.presupuestoTitulo
                    ? t("ingresosPresupuestoSubtitle", { presupuesto: datos.presupuestoTitulo })
                    : t("sinPresupuesto")}
                </p>
              </div>
              <div className="text-right text-xs tabular-nums">
                <p className="text-tinta-2">
                  {t("presupuestado")}:{" "}
                  <strong className="text-tinta">{fmtDop(datos.ingresosPresupuesto.totalPresupuestado)}</strong>
                </p>
                <p className="text-tinta-2">
                  {t("ejecutado")}:{" "}
                  <strong className="text-tinta">{fmtDop(datos.ingresosPresupuesto.totalEjecutado)}</strong>
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={ingresosPresupuestoAreas}
              claveX="area"
              nombreEjeX={t("areaColumna")}
              series={[
                { clave: "presupuestado", nombre: t("presupuestado"), color: TONO.presupuesto },
                { clave: "ejecutado", nombre: t("ejecutado"), color: TONO.ingreso },
              ]}
              etiqueta={t("ingresosPresupuestoTitle")}
              vacio={t("vacio")}
              orientacion="filas"
              radioEje={150}
              formato={fmtDop}
            />
          </CardContent>
        </Card>
      </div>

      {/* Fila 3: Concentración por cuenta contable (solo nombres, sin códigos) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("concentracionGastosTitle")}</CardTitle>
            <p className="text-meta mt-0.5">{t("concentracionGastosSubtitle")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={datos.concentracionGastos}
              claveX="nombre"
              nombreEjeX={t("cuentaColumna")}
              series={[{ clave: "monto", nombre: t("gasto"), color: TONO.gasto }]}
              etiqueta={t("concentracionGastosTitle")}
              vacio={t("vacio")}
              orientacion="filas"
              radioEje={175}
              formato={fmtDop}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("concentracionIngresosTitle")}</CardTitle>
            <p className="text-meta mt-0.5">{t("concentracionIngresosSubtitle")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={datos.concentracionIngresos}
              claveX="nombre"
              nombreEjeX={t("cuentaColumna")}
              series={[{ clave: "monto", nombre: t("ingreso"), color: TONO.ingreso }]}
              etiqueta={t("concentracionIngresosTitle")}
              vacio={t("vacio")}
              orientacion="filas"
              radioEje={175}
              formato={fmtDop}
            />
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
