"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GraficoAnillo,
  GraficoBarras,
  GraficoLinea,
  LeyendaGrafico,
  TONO,
} from "@/components/ui/grafico";
import { cn } from "@/lib/utils";

type DatoSimple = { nombre: string; valor: number; color?: string };

function TarjetaAnilloConLeyenda({
  titulo,
  subtitulo,
  datos,
  total,
  etiquetaTotal,
  vacio,
}: {
  titulo: string;
  subtitulo: string;
  datos: readonly DatoSimple[];
  total: number;
  etiquetaTotal: string;
  vacio: string;
}) {
  const [activo, setActivo] = useState<number | null>(null);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{titulo}</CardTitle>
        <p className="text-meta">{subtitulo}</p>
      </CardHeader>
      <CardContent>
        <div className="grid items-center gap-4 sm:grid-cols-2">
          <GraficoAnillo
            datos={datos}
            etiqueta={titulo}
            vacio={vacio}
            centro={{ valor: total, etiqueta: etiquetaTotal }}
            activo={activo}
            alPasar={setActivo}
          />
          <LeyendaGrafico
            enLista
            items={datos.map((d) => ({ nombre: d.nombre, valor: d.valor, color: d.color }))}
          />
        </div>
      </CardContent>
    </Card>
  );
}

/** Gráficos ejecutivos de Operaciones en `/reportes?vista=operaciones`. */
export function PanelOperacionesReportes({
  porEstado,
  tareas,
  avanceProyectos,
}: {
  porEstado: readonly DatoSimple[];
  tareas: readonly DatoSimple[];
  avanceProyectos: readonly DatoSimple[];
}) {
  const t = useTranslations("reports");
  const totalProyectos = porEstado.reduce((s, f) => s + f.valor, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <TarjetaAnilloConLeyenda
          titulo={t("ops.byState")}
          subtitulo={t("ops.byStateHint")}
          datos={porEstado}
          total={totalProyectos}
          etiquetaTotal={t("ops.stats.projects")}
          vacio={t("empty")}
        />

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("ops.tasks")}</CardTitle>
            <p className="text-meta">{t("ops.tasksHint")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={tareas}
              claveX="nombre"
              series={[{ clave: "valor", nombre: t("tasksCount"), color: TONO.base }]}
              etiqueta={t("ops.tasks")}
              vacio={t("empty")}
              altura={230}
              colorFila={(_f, i) => tareas[i]?.color ?? ""}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("ops.progress")}</CardTitle>
          <p className="text-meta">{t("ops.progressHint")}</p>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={avanceProyectos}
            claveX="nombre"
            series={[{ clave: "valor", nombre: t("progressLabel"), color: TONO.oscuro }]}
            etiqueta={t("ops.progress")}
            vacio={t("empty")}
            orientacion="filas"
            dominio={[0, 100]}
            formato={(n) => `${n}%`}
          />
        </CardContent>
      </Card>
    </div>
  );
}

/** Gráficos ejecutivos de Académico en `/reportes?vista=academico`. */
export function PanelAcademicoReportes({
  bandas,
  porMateria,
}: {
  bandas: readonly DatoSimple[];
  porMateria: readonly DatoSimple[];
}) {
  const t = useTranslations("reports");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("academic.distribution")}</CardTitle>
          <p className="text-meta">{t("academic.distributionHint")}</p>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={bandas}
            claveX="nombre"
            series={[{ clave: "valor", nombre: t("gradesCount") }]}
            etiqueta={t("academic.distribution")}
            vacio={t("empty")}
            altura={250}
            colorFila={(_f, i) => bandas[i]?.color ?? ""}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("academic.bySubject360")}</CardTitle>
          <p className="text-meta">{t("academic.bySubject360Hint")}</p>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={porMateria}
            claveX="nombre"
            series={[{ clave: "valor", nombre: t("avgLabel"), color: TONO.base }]}
            etiqueta={t("academic.bySubject360")}
            vacio={t("empty")}
            orientacion="filas"
            dominio={[0, 100]}
            formato={(n) => n.toFixed(1)}
          />
        </CardContent>
      </Card>
    </div>
  );
}

const fmtUsd = (n: number) => `$${Math.round(n).toLocaleString()}`;

/** Gráficos ejecutivos de Finanzas en `/reportes?vista=finanzas` con selector Barras | Tendencia. */
export function PanelFinanzasReportes({
  flujo,
  ingresosPorCat,
  egresosPorCat,
  etiquetas,
}: {
  flujo: readonly { mes: string; ingresos: number; egresos: number }[];
  ingresosPorCat: readonly DatoSimple[];
  egresosPorCat: readonly DatoSimple[];
  etiquetas: { ingreso: string; egreso: string };
}) {
  const t = useTranslations("reports");
  const [modoFlujo, setModoFlujo] = useState<"barras" | "tendencia">("barras");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle>{t("finance.flow")}</CardTitle>
              <p className="text-meta mt-0.5">{t("finance.flowHint")}</p>
            </div>
            <div className="inline-flex rounded-full border border-linea bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setModoFlujo("barras")}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                  modoFlujo === "barras"
                    ? "bg-card text-tinta shadow-card"
                    : "text-tinta-2 hover:text-tinta",
                )}
              >
                {t("viewBars")}
              </button>
              <button
                type="button"
                onClick={() => setModoFlujo("tendencia")}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                  modoFlujo === "tendencia"
                    ? "bg-card text-tinta shadow-card"
                    : "text-tinta-2 hover:text-tinta",
                )}
              >
                {t("viewTrend")}
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {modoFlujo === "barras" ? (
            <GraficoBarras
              datos={flujo}
              claveX="mes"
              series={[
                { clave: "ingresos", nombre: etiquetas.ingreso, color: TONO.ingreso },
                { clave: "egresos", nombre: etiquetas.egreso, color: TONO.gasto },
              ]}
              etiqueta={t("finance.flow")}
              vacio={t("empty")}
              altura={260}
              formato={fmtUsd}
              formatoX={(mes) => mes.slice(5)}
            />
          ) : (
            <GraficoLinea
              datos={flujo.map((f) => ({ ...f, mes: f.mes.slice(5) }))}
              claveX="mes"
              series={[
                { clave: "ingresos", nombre: etiquetas.ingreso, color: TONO.ingreso },
                { clave: "egresos", nombre: etiquetas.egreso, color: TONO.gasto },
              ]}
              etiqueta={t("finance.flow")}
              vacio={t("empty")}
              area
              altura={260}
              formato={fmtUsd}
            />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("finance.incomeByCategory")}</CardTitle>
            <p className="text-meta">{t("finance.categoryHint")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={ingresosPorCat}
              claveX="nombre"
              series={[{ clave: "valor", nombre: etiquetas.ingreso, color: TONO.base }]}
              etiqueta={t("finance.incomeByCategory")}
              vacio={t("empty")}
              orientacion="filas"
              formato={fmtUsd}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("finance.expenseByCategory")}</CardTitle>
            <p className="text-meta">{t("finance.categoryHint")}</p>
          </CardHeader>
          <CardContent>
            <GraficoBarras
              datos={egresosPorCat}
              claveX="nombre"
              series={[{ clave: "valor", nombre: etiquetas.egreso, color: TONO.tinta }]}
              etiqueta={t("finance.expenseByCategory")}
              vacio={t("empty")}
              orientacion="filas"
              formato={fmtUsd}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
