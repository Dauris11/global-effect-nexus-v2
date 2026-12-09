"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Card } from "@/components/ui/card";
import { AudioLines, Settings } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import type { ResumenVozMes } from "@/server/ia/voz";

/**
 * Medidor de la voz de Elly, APARTE del de tokens: se paga por segundo de GPU en
 * Modal y tiene su propio presupuesto. El costo es estimado; el exacto es el del
 * panel de Modal. Al llegar al presupuesto Elly sigue con la voz del navegador.
 */
export function TarjetaVozElly({ resumen }: { resumen: ResumenVozMes }) {
  const t = useTranslations("iaAdmin.voz");
  const formato = useFormatter();
  const usd = (n: number) => formato.number(n, { style: "currency", currency: "USD", maximumFractionDigits: 2 });

  return (
    <section aria-labelledby="titulo-voz-elly" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-voz-elly" className="text-section text-tinta flex items-center gap-2 font-semibold">
          <AudioLines className="size-[18px]" aria-hidden />
          {t("titulo")}
        </h2>
        <Link
          href="/configuracion/parametros"
          className="text-label text-marca-700 inline-flex min-h-11 items-center gap-1.5 font-semibold hover:underline"
        >
          <Settings className="size-4" aria-hidden />
          {t("cambiarPresupuesto")}
        </Link>
      </div>

      <Card className="space-y-3 p-5">
        <div className="text-label flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-tinta font-semibold">
            {t("gastado", { gastado: usd(resumen.costoUsd), presupuesto: usd(resumen.presupuestoUsd) })}
          </span>
          <span className="text-tinta-2">{t("porcentaje", { n: resumen.porcentaje })}</span>
        </div>
        <Progress value={resumen.porcentaje} tono={resumen.agotado ? "tinta" : "acento"} aria-label={t("titulo")} />
        <p className="text-meta text-tinta-2">{resumen.agotado ? t("agotado") : t("nota")}</p>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard variant="centrada" valor={formato.number(resumen.lecturas)} etiqueta={t("lecturas")} />
        <StatCard variant="centrada" valor={formato.number(resumen.caracteres)} etiqueta={t("caracteres")} />
        <StatCard
          variant="centrada"
          valor={formato.number(Math.round(resumen.segundosCobrados / 60))}
          etiqueta={t("minutosGpu")}
        />
        <StatCard variant="centrada" valor={formato.number(resumen.personas)} etiqueta={t("personas")} />
      </div>
    </section>
  );
}
