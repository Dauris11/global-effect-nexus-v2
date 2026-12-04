import type { Metadata } from "next";
import { GraduationCap, HandCoins, HeartHandshake } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarrasDesglosables, CifraDesglosable } from "@/components/reportes/desglosables";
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
      <EncabezadoReporte exportar="reporte-patrocinadores" titulo={tm("patrocinadores")} intro={t("intro.patrocinadores")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={cifras.activos} etiqueta={t("sponsors.active")} icono={HeartHandshake} acento />
        <StatCard valor={cifras.conBecados} etiqueta={t("sponsors.withScholars")} icono={HandCoins} />
        <StatCard valor={cifras.becadosPatrocinados} etiqueta={t("sponsors.sponsoredScholars")} icono={GraduationCap} />
        <CifraDesglosable valor={cifras.soloFundacion} etiqueta={t("students.foundationOnly")} icono="fundacion" clave="becados.soloFundacion" />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t("sponsors.chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BarrasDesglosables
            clave="becados.patrocinador"
            campo="id"
            prefijo={t("sponsors.scholars")}
            datos={porPatrocinador.map((p) => ({ id: p.id, nombre: p.nombre, valor: p.valor }))}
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
