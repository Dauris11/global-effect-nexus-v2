import type { Metadata } from "next";
import { Camera, Images } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PanelReclutamientoHabitudes } from "@/components/habitudes/reclutamiento-panel";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { datosReclutamientoHabitudes } from "@/server/habitudes/reclutamiento";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment" });

  return { title: t("title") };
}

/**
 * Reclutamiento y primer filtro de Habitudes:
 *  - Profesor de Habitudes: recolecta ficha completa (identidad, vida, familia, economía, vivienda y salud) en `reclutado`.
 *  - Director de Habitudes: revisa la ficha y decide el primer filtro hacia `postulado`.
 */
export default async function PaginaReclutamientoHabitudes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ nuevo?: string; liceo?: string }>;
}) {
  const { locale } = await params;
  const { nuevo, liceo } = await searchParams;

  await requerirPermiso("expedientes.postular");
  const [t, th, datos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    getTranslations({ locale, namespace: "habitudes" }),
    datosReclutamientoHabitudes(),
    mensajesCliente(["habitudes", "records", "estados"]),
  ]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={datos.esDirector ? t("subtitleDirector") : t("subtitleTeacher")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/habitudes/visitas/registrar" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Camera className="size-4" aria-hidden />
              {th("tabLogVisitShort")}
            </Link>
            <Link href="/habitudes/evidencias" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Images className="size-4" aria-hidden />
              {th("tabEvidencesShort")}
            </Link>
          </div>
        }
      />
      <NextIntlClientProvider messages={mensajes}>
        <PanelReclutamientoHabitudes
          datos={datos}
          abrirNuevoInicial={nuevo === "1"}
          liceoInicialId={liceo ?? ""}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
