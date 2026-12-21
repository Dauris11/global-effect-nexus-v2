import type { Metadata } from "next";
import { Camera } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { AsistenteReclutamiento } from "@/components/habitudes/reclutamiento/asistente-reclutamiento";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MUNICIPIOS_LA_VEGA } from "@/lib/la-vega-geografia";
import type { FichaReclutado } from "@/lib/reclutamiento";
import { contextoReclutamiento, liceosParaReclutar, visitaParaReclutar } from "@/server/habitudes/reclutamiento";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment" });

  return { title: t("newTitle") };
}

/**
 * Reclutar a un estudiante con el formulario guiado. Con `?visita=` sale de una visita registrada:
 * el liceo queda fijado y la ficha se enlaza a esa visita (si la visita no es de quien recluta, se
 * ignora; la acción lo vuelve a comprobar). Con `?liceo=` solo se preselecciona el liceo.
 */
export default async function PaginaNuevoReclutado({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ visita?: string; liceo?: string }>;
}) {
  const { locale } = await params;
  const { visita: visitaId, liceo } = await searchParams;

  const usuario = await requerirPermiso("expedientes.postular");
  const [t, ctx, liceos, visita, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    contextoReclutamiento(),
    liceosParaReclutar(),
    visitaParaReclutar(visitaId),
    mensajesCliente(["habitudes", "records", "appUi", "entrevistaElly", "guiaEntrevista"]),
  ]);

  const liceoInicial = visita?.liceo_id ?? (liceo && liceos.some((l) => l.id === liceo) ? liceo : liceos[0]?.id ?? "");
  // Lo que casi siempre es igual va ya puesto: el profesor solo lo cambia si no aplica.
  const fichaInicial: FichaReclutado = {
    liceo_id: liceoInicial,
    grado: "5to Secundaria",
    seccion: "A",
    nacionalidad: "Dominicana",
    pais_residencia: "República Dominicana",
    municipio: MUNICIPIOS_LA_VEGA[0].nombre,
  };

  return (
    <PageContainer className="max-w-3xl space-y-6">
      <PageHeader
        title={t("newTitle")}
        subtitle={
          visita ? (
            <span className="inline-flex items-center gap-1.5">
              <Camera aria-hidden className="size-4" />
              {t("fromVisitBanner", { school: visita.liceo_nombre, date: visita.fecha })}
            </span>
          ) : (
            t("newSubtitle")
          )
        }
        breadcrumb={[
          { etiqueta: t("breadcrumb"), href: "/habitudes/visitas/reclutamiento" },
          { etiqueta: t("newTitle") },
        ]}
      />
      <NextIntlClientProvider messages={mensajes}>
        <AsistenteReclutamiento
          usuarioId={ctx.usuarioId}
          idioma={usuario.idioma}
          conElly={usuarioTienePermiso(usuario, "ia.usar")}
          id={null} fichaInicial={fichaInicial} liceos={liceos} visita={visita} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
