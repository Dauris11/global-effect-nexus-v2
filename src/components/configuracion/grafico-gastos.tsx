"use client";

import { useTranslations } from "next-intl";

import { GraficoBarras } from "@/components/ui/grafico";
import { SERIE } from "@/lib/paleta";

/** Gasto medido de Claude y de la voz, mes a mes. */
export function GraficoGastos({ datos }: { datos: { mes: string; ia: number; voz: number }[] }) {
  const t = useTranslations("servicios.gastos.reporte");

  return (
    <section aria-labelledby="grafico-gastos" className="rounded-card border border-linea bg-card p-4">
      <h2 id="grafico-gastos" className="pb-3 text-[15px] font-bold text-tinta">
        {t("grafico")}
      </h2>
      <GraficoBarras
        datos={datos}
        claveX="mes"
        nombreEjeX={t("mes")}
        series={[
          { clave: "ia", nombre: t("ia"), color: SERIE[0] },
          { clave: "voz", nombre: t("voz"), color: SERIE[1] },
        ]}
        etiqueta={t("grafico")}
        vacio={t("graficoVacio")}
        formato={(n) => `US$${n.toFixed(2)}`}
      />
    </section>
  );
}
