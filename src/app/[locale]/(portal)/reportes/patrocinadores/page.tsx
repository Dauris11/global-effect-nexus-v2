import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { requerirPermiso } from "@/lib/auth";
import { becadosPorPatrocinador, cifrasDePatrocinio } from "@/server/reportes/patrocinadores";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("patrocinadores") };
}

/** Reportes › Patrocinadores: cuántos hay, a cuántos becados acompañan y cuántos beca la Fundación sola. */
export default async function ReportePatrocinadores({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requerirPermiso("patrocinadores.leer");

  const [t, tm, cifras, porPatrocinador] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    cifrasDePatrocinio(),
    becadosPorPatrocinador(),
  ]);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("patrocinadores")} intro={t("intro.patrocinadores")} />

      <CifrasReporte
        cifras={[
          { etiqueta: t("sponsors.active"), valor: cifras.activos },
          { etiqueta: t("sponsors.withScholars"), valor: cifras.conBecados },
          { etiqueta: t("sponsors.sponsoredScholars"), valor: cifras.becadosPatrocinados },
          { etiqueta: t("students.foundationOnly"), valor: cifras.soloFundacion, desglose: "becados.soloFundacion" },
        ]}
      />

      <TablaReporte
        titulo={t("sponsors.chartTitle")}
        vacio={t("empty")}
        columnas={[{ etiqueta: tm("patrocinadores") }, { etiqueta: t("sponsors.scholars"), numero: true }]}
        filas={porPatrocinador.map((p) => [p.nombre, p.valor])}
        desgloses={porPatrocinador.map((p) => (p.valor > 0 ? { clave: "becados.patrocinador" as const, valor: p.id, titulo: `${t("sponsors.scholars")} · ${p.nombre}` } : null))}
      />
    </PageContainer>
  );
}
