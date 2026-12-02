import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { PanelReclutamientoHabitudes } from "@/components/habitudes/reclutamiento-panel";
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
 *  - Profesor de Habitudes: recolecta vida, familia, economía y liceo en `reclutado`.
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
  const [t, datos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    datosReclutamientoHabitudes(),
    mensajesCliente(["habitudes", "records", "estados"]),
  ]);

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={datos.esDirector ? t("subtitleDirector") : t("subtitleTeacher")}
      />
      <NextIntlClientProvider messages={mensajes}>
        <PanelReclutamientoHabitudes
          datos={datos}
          abrirNuevoInicial={nuevo === "1"}
          liceoInicialId={liceo ?? ""}
        />
      </NextIntlClientProvider>
    </div>
  );
}
