import type { Metadata } from "next";
import { Building2, Camera, CheckCircle2, Clock, Images, Sparkles, UserPlus } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { GraficoCoberturaLiceos } from "@/components/habitudes/graficos-director";
import { ListaLiceos } from "@/components/habitudes/lista-liceos";
import { PanelDirectorHabitudes } from "@/components/habitudes/panel-director-habitudes";
import { variantesBoton } from "@/components/ui/button-variantes";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { estadoDeLiceo } from "@/lib/habitudes-estado";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarLiceosHabitudes } from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("schools") };
}

/** Director: cobertura de visitas, estado de liceos y mapa de la red en La Vega. */
export default async function PaginaLiceosHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.supervisar");
  const [t, ts, th, liceos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "habitudes.schools" }),
    getTranslations({ locale, namespace: "habitudes" }),
    listarLiceosHabitudes(),
    mensajesCliente(["habitudes"]),
  ]);

  const hoy = claveDia();
  const estados = liceos.map((l) => estadoDeLiceo(l.ultimaVisita ?? null, hoy));
  const alDia = estados.filter((e) => e === "activa").length;
  const porVencer = estados.filter((e) => e === "por_vencer").length;
  const pendientes = estados.filter((e) => e === "pendiente").length;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("schools")}
        subtitle={ts("coverageHint")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {usuarioTienePermiso(usuario, "habitudes.evidencias.subir") && (
              <Link href="/habitudes/visitas/registrar" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Camera className="size-4" aria-hidden />
                {th("tabLogVisitShort")}
              </Link>
            )}
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/reclutamiento?nuevo=1" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {th("recruitment.newBtn")}
              </Link>
            )}
            <Link href="/habitudes/evidencias" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Images className="size-4" aria-hidden />
              {th("tabEvidencesShort")}
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={liceos.length} etiqueta={ts("schoolPlural")} icono={Building2} />
        <StatCard valor={alDia} etiqueta={ts("states.activa")} icono={CheckCircle2} acento />
        <StatCard valor={porVencer} etiqueta={ts("states.por_vencer")} icono={Clock} />
        <StatCard valor={pendientes} etiqueta={ts("states.pendiente")} icono={Sparkles} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <GraficoCoberturaLiceos alDia={alDia} porVencer={porVencer} pendientes={pendientes} />
      </NextIntlClientProvider>

      <ListaLiceos liceos={liceos} idioma={locale === "en" ? "en" : "es"} />

      <NextIntlClientProvider messages={mensajes}>
        <PanelDirectorHabitudes
          liceos={liceos}
          profesores={[]}
          docentesDisponibles={[]}
          estudiantesDisponibles={[]}
          parte="liceos"
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
