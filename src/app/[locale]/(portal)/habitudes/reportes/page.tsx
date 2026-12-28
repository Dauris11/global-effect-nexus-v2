import type { Metadata } from "next";
import { Building2, Images, UserPlus, UsersRound } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";
import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { fechaCorta } from "@/lib/fechas";
import { estadoDeUbicacion } from "@/lib/habitudes-horario";
import { puedeSeguirProfesores } from "@/lib/profesores-habitudes";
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

/**
 * Director: impacto del programa por mes y por liceo. Es también Reportes › Habitudes. Desde dic 2026 es un reporte
 * como documento: resumen, impacto por mes y por liceo en tablas, y la barra para exportarlo entero o imprimirlo.
 */
export default async function PaginaReportesHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirUsuario();

  if (!puedeSeguirProfesores(usuario)) await requerirPermiso("habitudes.supervisar");
  const idioma = locale === "en" ? "en" : "es";
  const [t, tr, th, te, reporte] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "habitudes.reports" }),
    getTranslations({ locale, namespace: "habitudes" }),
    getTranslations({ locale, namespace: "estados" }),
    reporteImpactoHabitudes(),
  ]);

  const totalVisitas = reporte.porLiceo.reduce((s, l) => s + l.visitas, 0);
  const totalEstudiantes = reporte.porLiceo.reduce((s, l) => s + l.estudiantes, 0);
  const liceosConVisitas = reporte.porLiceo.filter((l) => l.visitas > 0).length;
  const promedioPorVisita = totalVisitas > 0 ? Math.round((totalEstudiantes / totalVisitas) * 10) / 10 : 0;
  const mes = (clave: string) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${clave}-01T00:00:00Z`));

  return (
    // `hoja-imprimible`: desde el módulo de Habitudes no está el layout de Reportes, que ya la pone.
    <PageContainer className="hoja-imprimible space-y-6">
      <EncabezadoReporte
        titulo={t("impactReports")}
        intro={th("pageSubtitle")}
        secondaryActions={
          <div className="no-imprimir flex flex-wrap items-center gap-2">
            <Link href="/habitudes/evidencias" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Images className="size-4" aria-hidden />
              {t("evidences")}
            </Link>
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

      <CifrasReporte
        cifras={[
          { etiqueta: th("statVisitsCompleted"), valor: totalVisitas },
          { etiqueta: th("statStudentsImpacted"), valor: totalEstudiantes },
          { etiqueta: th("statHighSchools"), valor: liceosConVisitas },
          { etiqueta: tr("avgPerVisit"), valor: promedioPorVisita.toFixed(1) },
        ]}
      />

      <TablaReporte
        titulo={tr("byMonth")}
        vacio={tr("empty")}
        columnas={[{ etiqueta: tr("month") }, { etiqueta: tr("visits"), numero: true }, { etiqueta: tr("students"), numero: true }]}
        filas={reporte.porMes.map((m) => [mes(m.mes), m.visitas, m.estudiantes])}
      />

      <TablaReporte
        titulo={tr("bySchool")}
        vacio={tr("empty")}
        columnas={[{ etiqueta: tr("school") }, { etiqueta: tr("visits"), numero: true }, { etiqueta: tr("students"), numero: true }]}
        filas={reporte.porLiceo.map((l) => [l.liceo, l.visitas, l.estudiantes])}
      />

      <TablaReporte
        titulo={tr("byTeacher")}
        vacio={tr("empty")}
        columnas={[
          { etiqueta: tr("teacher") },
          ...["visits", "withPhotos", "atSchool", "away", "unverified", "students"].map((c) => ({ etiqueta: tr(c), numero: true })),
        ]}
        filas={reporte.porProfesor.map((p) => [p.profesor, p.visitas, p.conFotos, p.enLiceo, p.fuera, p.sinComprobar, p.estudiantes])}
      />

      <TablaReporte
        titulo={tr("evidenceList")}
        vacio={tr("empty")}
        columnas={[
          { etiqueta: tr("date") },
          { etiqueta: tr("teacher") },
          { etiqueta: tr("school") },
          { etiqueta: tr("students"), numero: true },
          { etiqueta: tr("photos"), numero: true },
          { etiqueta: tr("location") },
          { etiqueta: tr("meters"), numero: true },
        ]}
        filas={reporte.evidencias.map((e) => [
          fechaCorta(e.fecha, idioma), e.profesor, e.liceo, e.estudiantes, e.fotos, <StatusBadge key={e.id} status={estadoDeUbicacion(e)} />, e.distancia_m ?? "—",
        ])}
        exportar={reporte.evidencias.map((e) => [e.fecha, e.profesor, e.liceo, e.estudiantes, e.fotos, te(estadoDeUbicacion(e)), e.distancia_m])}
      />
    </PageContainer>
  );
}
