import type { Metadata } from "next";
import { GraduationCap, HandCoins, HeartHandshake, Landmark } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraficoBarras } from "@/components/ui/grafico";
import { StatCard } from "@/components/ui/stat-card";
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
      <PageHeader title={tm("patrocinadores")} subtitle={t("intro.patrocinadores")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={cifras.activos} etiqueta={t("sponsors.active")} icono={HeartHandshake} acento />
        <StatCard valor={cifras.conBecados} etiqueta={t("sponsors.withScholars")} icono={HandCoins} />
        <StatCard valor={cifras.becadosPatrocinados} etiqueta={t("sponsors.sponsoredScholars")} icono={GraduationCap} />
        <StatCard valor={cifras.soloFundacion} etiqueta={t("students.foundationOnly")} icono={Landmark} />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("sponsors.chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <GraficoBarras
            datos={porPatrocinador.map((p) => ({ nombre: p.nombre, valor: p.valor }))}
            claveX="nombre"
            nombreEjeX={tm("patrocinadores")}
            series={[{ clave: "valor", nombre: t("sponsors.scholars") }]}
            etiqueta={t("sponsors.chartTitle")}
            vacio={t("empty")}
            orientacion="filas"
            radioEje={220}
          />
        </CardContent>
      </Card>
    </PageContainer>
  );
}
