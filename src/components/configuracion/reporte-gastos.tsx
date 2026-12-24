import { getTranslations } from "next-intl/server";

import { GraficoGastos } from "@/components/configuracion/grafico-gastos";
import { BarraExportarReporte } from "@/components/reportes/barra-exportar-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { cifraDeMedida, totalDelMes } from "@/lib/gastos-servicios";
import { historialDeUso, panelDeGastos } from "@/server/servicios/gastos";

/** El mismo gasto como documento: por servicio este mes y lo medido en los últimos seis, para exportarlo o imprimirlo. */
export async function ReporteGastos({ locale }: { locale: string }) {
  const [t, panel, historial] = await Promise.all([getTranslations({ locale, namespace: "servicios" }), panelDeGastos(), historialDeUso()]);
  const usd = (n: number) => cifraDeMedida("gasto", n, locale);
  const numero = (n: number) => cifraDeMedida("tokens", n, locale);
  const nombreMes = (mes: string, month: "long" | "short") => new Intl.DateTimeFormat(locale, { month, year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`));
  const total = totalDelMes(panel.servicios);
  const uso = (s: (typeof panel.servicios)[number]) =>
    s.medidas
      .map((m) => {
        const valor = cifraDeMedida(m.clave, m.valor, locale);

        return `${t(`gastos.medida.${m.clave}`)}: ${m.limite ? t("gastos.valorDe", { valor, limite: cifraDeMedida(m.clave, m.limite, locale) }) : valor}`;
      })
      .join(" · ") || t("gastos.sinMedidas");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p data-periodo-reporte className="text-label font-semibold text-tinta-2">
          {nombreMes(historial.at(-1)!.mes, "long")}
        </p>
        <BarraExportarReporte titulo={t("gastos.reporte.titulo")} />
      </div>
      <TablaReporte
        titulo={t("gastos.reporte.porServicio")}
        vacio=""
        columnas={[{ etiqueta: t("gastos.reporte.servicio") }, { etiqueta: t("gastos.reporte.gasto"), numero: true }, { etiqueta: t("gastos.reporte.tope"), numero: true }, { etiqueta: t("gastos.reporte.origen") }, { etiqueta: t("gastos.reporte.uso") }]}
        filas={[
          ...panel.servicios.map((s) => [
            t(`items.${s.clave}.name`),
            s.gasto === null ? "—" : usd(s.gasto),
            s.tope === null ? "—" : usd(s.tope),
            t(`gastos.origen.${s.origen ?? "ninguno"}`),
            uso(s),
          ]),
          [t("gastos.total"), usd(total), panel.topeTotal === null ? "—" : usd(panel.topeTotal), "", ""],
        ]}
      />
      <GraficoGastos datos={historial.map((h) => ({ mes: nombreMes(h.mes, "short"), ia: Number(h.ia.toFixed(4)), voz: Number(h.voz.toFixed(4)) }))} />
      <TablaReporte
        titulo={t("gastos.reporte.porMes")}
        vacio=""
        columnas={[
          { etiqueta: t("gastos.reporte.mes") },
          { etiqueta: t("gastos.reporte.ia"), numero: true },
          { etiqueta: t("gastos.medida.llamadas"), numero: true },
          { etiqueta: t("gastos.medida.tokens"), numero: true },
          { etiqueta: t("gastos.reporte.voz"), numero: true },
          { etiqueta: t("gastos.medida.caracteres"), numero: true },
          { etiqueta: t("gastos.reporte.correos"), numero: true },
        ]}
        filas={[...historial].reverse().map((h) => [nombreMes(h.mes, "long"), usd(h.ia), numero(h.llamadas), numero(h.tokens), usd(h.voz), numero(h.caracteres), numero(h.correos)])}
      />
      <p className="text-meta">{t("gastos.reporte.nota")}</p>
    </div>
  );
}
