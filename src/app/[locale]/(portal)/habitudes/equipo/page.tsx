import type { Metadata } from "next";
import { BarChart3, Building2, CalendarCheck, UserPlus, UsersRound } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { GraficoVisitasEquipo } from "@/components/habitudes/graficos-director";
import { ListaEquipo } from "@/components/habitudes/lista-equipo";
import { PanelDirectorHabitudes } from "@/components/habitudes/panel-director-habitudes";
import { variantesBoton } from "@/components/ui/button-variantes";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveMes } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  listarDocentesYEstudiantesParaAsignacion,
  listarLiceosHabitudes,
  monitoreoProfesoresHabitudes,
} from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("team") };
}

/** Director: profesores con sus visitas del mes, gráfico de actividad y asignaciones a liceos. */
export default async function PaginaEquipoHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.supervisar");
  const [t, tt, profesores, liceos, asignacion, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "habitudes.team" }),
    monitoreoProfesoresHabitudes(),
    listarLiceosHabitudes(),
    listarDocentesYEstudiantesParaAsignacion(),
    mensajesCliente(["habitudes"]),
  ]);

  const visitasMes = profesores.reduce((s, p) => s + p.visitasMes, 0);
  const estudiantesAsignados = liceos.reduce((s, l) => s + (l.totalEstudiantes ?? 0), 0);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("team")}
        subtitle={tt("chartHint")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/habitudes/liceos" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Building2 className="size-4" aria-hidden />
              {t("schools")}
            </Link>
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/reclutamiento" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {t("recruitment")}
              </Link>
            )}
            <Link href="/habitudes/reportes" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <BarChart3 className="size-4" aria-hidden />
              {t("impactReports")}
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard valor={profesores.length} etiqueta={tt("teachersTotal")} icono={UsersRound} />
        <StatCard
          valor={visitasMes}
          etiqueta={tt("monthVisits", { mes: claveMes() })}
          icono={CalendarCheck}
          acento
        />
        <StatCard valor={estudiantesAsignados} etiqueta={tt("studentsInSchools")} icono={Building2} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <GraficoVisitasEquipo profesores={profesores} />
      </NextIntlClientProvider>

      <ListaEquipo profesores={profesores} idioma={locale === "en" ? "en" : "es"} />

      <NextIntlClientProvider messages={mensajes}>
        <PanelDirectorHabitudes
          liceos={liceos}
          profesores={profesores}
          docentesDisponibles={asignacion.docentes}
          estudiantesDisponibles={asignacion.estudiantes}
          parte="asignaciones"
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
