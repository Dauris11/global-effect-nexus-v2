import type { Metadata } from "next";
import { Building2, CalendarCheck, TrendingUp, UserPlus, Users, UsersRound } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { GraficoImpacto } from "@/components/habitudes/grafico-impacto";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { reporteImpactoHabitudes } from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("impactReports") };
}

/** Director: impacto del programa por mes y por liceo con KPIs y gráficos ECharts. */
export default async function PaginaReportesHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.supervisar");
  const [t, tr, th, reporte, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "habitudes.reports" }),
    getTranslations({ locale, namespace: "habitudes" }),
    reporteImpactoHabitudes(),
    mensajesCliente(["habitudes"]),
  ]);

  const totalVisitas = reporte.porLiceo.reduce((s, l) => s + l.visitas, 0);
  const totalEstudiantes = reporte.porLiceo.reduce((s, l) => s + l.estudiantes, 0);
  const liceosConVisitas = reporte.porLiceo.filter((l) => l.visitas > 0).length;
  const promedioPorVisita =
    totalVisitas > 0 ? Math.round((totalEstudiantes / totalVisitas) * 10) / 10 : 0;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("impactReports")}
        subtitle={th("pageSubtitle")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/habitudes/liceos" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Building2 className="size-4" aria-hidden />
              {t("schools")}
            </Link>
            <Link href="/habitudes/hoy" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <UsersRound className="size-4" aria-hidden />
              {t("teachersToday")}
            </Link>
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/visitas/reclutamiento" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {t("recruitment")}
              </Link>
            )}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          valor={totalVisitas}
          etiqueta={th("statVisitsCompleted")}
          icono={CalendarCheck}
          acento
        />
        <StatCard
          valor={totalEstudiantes}
          etiqueta={th("statStudentsImpacted")}
          icono={Users}
        />
        <StatCard
          valor={liceosConVisitas}
          etiqueta={th("statHighSchools")}
          icono={Building2}
        />
        <StatCard
          valor={promedioPorVisita.toFixed(1)}
          etiqueta={tr("avgPerVisit")}
          icono={TrendingUp}
        />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <GraficoImpacto meses={reporte.porMes} liceos={reporte.porLiceo} />
      </NextIntlClientProvider>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{tr("bySchool")}</CardTitle>
          <p className="text-meta">{tr("bySchoolHint")}</p>
        </CardHeader>
        <CardContent>
          {reporte.porLiceo.length === 0 ? (
            <EmptyState icon={Building2} title={tr("empty")} readOnly />
          ) : (
            <div className="overflow-x-auto rounded-control border border-linea">
              <table className="w-full text-sm">
                <thead className="text-meta border-b border-linea text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium">{tr("school")}</th>
                    <th className="px-4 py-3 text-right font-medium">{tr("visits")}</th>
                    <th className="px-4 py-3 text-right font-medium">{tr("students")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {reporte.porLiceo.map((l) => (
                    <tr key={l.liceo} className="hover:bg-muted/40">
                      <td className="px-4 py-3 font-medium text-tinta">{l.liceo}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{l.visitas}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{l.estudiantes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
