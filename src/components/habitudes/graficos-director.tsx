"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraficoAnillo, GraficoBarras, LeyendaGrafico, TONO } from "@/components/ui/grafico";

/** Cobertura de visitas por estado de los liceos (`/habitudes/liceos`). */
export function GraficoCoberturaLiceos({
  alDia,
  porVencer,
  pendientes,
}: {
  alDia: number;
  porVencer: number;
  pendientes: number;
}) {
  const t = useTranslations("habitudes.schools");
  const tRep = useTranslations("habitudes.reports");
  const [activo, setActivo] = useState<number | null>(null);
  const total = alDia + porVencer + pendientes;

  const serie = [
    { nombre: t("states.activa"), valor: alDia, color: TONO.base },
    { nombre: t("states.por_vencer"), valor: porVencer, color: TONO.suave },
    { nombre: t("states.pendiente"), valor: pendientes, color: TONO.neutro },
  ];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{t("coverageTitle")}</CardTitle>
        <p className="text-meta">{t("coverageHint")}</p>
      </CardHeader>
      <CardContent>
        <div className="grid items-center gap-4 sm:grid-cols-2">
          <GraficoAnillo
            datos={serie}
            etiqueta={t("coverageTitle")}
            vacio={tRep("empty")}
            centro={{ valor: total, etiqueta: t("schoolPlural") }}
            activo={activo}
            alPasar={setActivo}
          />
          <LeyendaGrafico enLista items={serie} />
        </div>
      </CardContent>
    </Card>
  );
}

/** Carga mensual de visitas por profesor de Habitudes (`/habitudes/equipo`). */
export function GraficoVisitasEquipo({
  profesores,
}: {
  profesores: readonly { nombre: string; visitasMes: number }[];
}) {
  const t = useTranslations("habitudes.team");
  const tRep = useTranslations("habitudes.reports");

  const datos = [...profesores]
    .sort((a, b) => b.visitasMes - a.visitasMes)
    .map((p, i) => ({
      nombre: p.nombre,
      visitas: p.visitasMes,
      color: i === 0 ? TONO.oscuro : TONO.base,
    }));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{t("chartTitle")}</CardTitle>
        <p className="text-meta">{t("chartHint")}</p>
      </CardHeader>
      <CardContent>
        <GraficoBarras
          datos={datos}
          claveX="nombre"
          series={[{ clave: "visitas", nombre: tRep("visits"), color: TONO.base }]}
          etiqueta={t("chartTitle")}
          vacio={tRep("empty")}
          orientacion="filas"
          colorFila={(_f, i) => datos[i]?.color ?? ""}
        />
      </CardContent>
    </Card>
  );
}
