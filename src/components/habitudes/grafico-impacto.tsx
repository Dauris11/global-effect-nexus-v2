"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraficoBarras, GraficoLinea, TONO } from "@/components/ui/grafico";
import type { ImpactoMensual } from "@/lib/habitudes";
import { cn } from "@/lib/utils";

/** Gráficos ejecutivos de impacto Habitudes: tendencia mensual (Barras | Tendencia) y ranking por liceo. */
export function GraficoImpacto({
  meses,
  liceos = [],
}: {
  meses: readonly ImpactoMensual[];
  liceos?: readonly { liceo: string; visitas: number; estudiantes: number }[];
}) {
  const t = useTranslations("habitudes.reports");
  const [modo, setModo] = useState<"barras" | "tendencia">("barras");

  const datosMeses = meses.map((m) => ({
    mes: m.mes,
    visitas: m.visitas,
    estudiantes: m.estudiantes,
  }));

  const topLiceos = [...liceos]
    .sort((a, b) => b.estudiantes - a.estudiantes)
    .slice(0, 10)
    .map((l) => ({
      liceo: l.liceo,
      estudiantes: l.estudiantes,
      visitas: l.visitas,
    }));

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle>{t("byMonth")}</CardTitle>
              <p className="text-meta mt-0.5">{t("chartLabel")}</p>
            </div>
            <div className="inline-flex rounded-full border border-linea bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setModo("barras")}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                  modo === "barras"
                    ? "bg-card text-tinta shadow-card"
                    : "text-tinta-2 hover:text-tinta",
                )}
              >
                {t("viewBars")}
              </button>
              <button
                type="button"
                onClick={() => setModo("tendencia")}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 font-medium transition-colors",
                  modo === "tendencia"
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
          {modo === "barras" ? (
            <GraficoBarras
              datos={datosMeses}
              claveX="mes"
              series={[
                { clave: "visitas", nombre: t("visits"), color: TONO.oscuro },
                { clave: "estudiantes", nombre: t("students"), color: TONO.base },
              ]}
              etiqueta={t("chartLabel")}
              vacio={t("empty")}
              altura={260}
            />
          ) : (
            <GraficoLinea
              datos={datosMeses}
              claveX="mes"
              series={[
                { clave: "estudiantes", nombre: t("students"), color: TONO.base },
                { clave: "visitas", nombre: t("visits"), color: TONO.oscuro },
              ]}
              etiqueta={t("chartLabel")}
              vacio={t("empty")}
              area
              altura={260}
            />
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader className="pb-2">
          <CardTitle>{t("bySchool")}</CardTitle>
          <p className="text-meta">{t("bySchoolHint")}</p>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={topLiceos}
            claveX="liceo"
            series={[{ clave: "estudiantes", nombre: t("students"), color: TONO.base }]}
            etiqueta={t("bySchool")}
            vacio={t("empty")}
            orientacion="filas"
            altura={260}
          />
        </CardContent>
      </Card>
    </div>
  );
}
