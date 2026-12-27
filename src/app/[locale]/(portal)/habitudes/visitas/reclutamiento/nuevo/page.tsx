import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PromedioMinimo } from "@/components/habitudes/precalificacion/promedio-minimo";
import { AsistenteReclutamiento } from "@/components/habitudes/reclutamiento/asistente-reclutamiento";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { redirect } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { MUNICIPIOS_LA_VEGA } from "@/lib/la-vega-geografia";
import { promedioCompleto } from "@/lib/precalificacion";
import { usuarioTienePermiso } from "@/lib/rbac";
import type { FichaReclutado } from "@/lib/reclutamiento";
import { precalificacionAprobada } from "@/server/habitudes/precalificacion";
import { contextoReclutamiento } from "@/server/habitudes/reclutamiento";
import { parametros } from "@/server/parametros/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment" });

  return { title: t("newTitle") };
}

/**
 * La entrevista de un estudiante ya precalificado (0246), con el formulario guiado. Sale siempre de `?precalificacion=`:
 * de ahí vienen su nombre, su liceo y su récord. Sin una aprobada y visible se va a la lista; la acción lo vuelve a mirar.
 */
export default async function PaginaNuevoReclutado({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ precalificacion?: string }>;
}) {
  const { locale } = await params;
  const { precalificacion: id } = await searchParams;

  const usuario = await requerirPermiso("expedientes.postular");
  const ctx = await contextoReclutamiento();
  const previa = await precalificacionAprobada(ctx, id);

  if (!previa) return redirect({ href: "/habitudes/visitas/precalificacion", locale });

  const [t, valores, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    parametros(),
    mensajesCliente(["habitudes", "records", "appUi", "entrevistaElly", "guiaEntrevista"]),
  ]);
  const promedio = promedioCompleto(previa.grados);
  // Lo que casi siempre es igual va ya puesto: el profesor solo lo cambia si no aplica.
  const fichaInicial: FichaReclutado = {
    liceo_id: previa.liceo_id,
    nombre: previa.nombre ?? "",
    grado: previa.grado ?? "5to Secundaria",
    seccion: previa.seccion ?? "A",
    nacionalidad: "Dominicana",
    pais_residencia: "República Dominicana",
    municipio: MUNICIPIOS_LA_VEGA[0].nombre,
  };

  return (
    <PageContainer className="max-w-3xl space-y-6">
      <PageHeader
        title={previa.nombre ?? t("newTitle")}
        subtitle={promedio !== null ? <PromedioMinimo promedio={promedio} minimo={Number(valores["becas.promedio_liceo_minimo"]) || 89} /> : t("newSubtitle")}
        breadcrumb={[{ etiqueta: t("breadcrumb"), href: "/habitudes/visitas/reclutamiento" }, { etiqueta: t("newTitle") }]}
      />
      <NextIntlClientProvider messages={mensajes}>
        <AsistenteReclutamiento
          usuarioId={ctx.usuarioId}
          idioma={usuario.idioma}
          conElly={usuarioTienePermiso(usuario, "ia.usar")}
          id={null}
          fichaInicial={fichaInicial}
          liceos={[]}
          precalificacion={{ id: previa.id, liceo_id: previa.liceo_id, liceo: previa.liceo }}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
