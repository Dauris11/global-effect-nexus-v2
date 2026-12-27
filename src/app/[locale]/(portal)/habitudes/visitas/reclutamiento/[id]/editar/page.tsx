import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { AsistenteReclutamiento } from "@/components/habitudes/reclutamiento/asistente-reclutamiento";
import { redirect } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { candidatoReclutamiento, liceosParaReclutar } from "@/server/habitudes/reclutamiento";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment" });

  return { title: t("editBtn") };
}

/**
 * Completar o corregir una ficha con el mismo formulario guiado. Se puede mientras está en
 * `reclutado`; en `postulado` solo el director (misma regla que la acción). Lo demás vuelve a la ficha.
 */
export default async function PaginaEditarReclutado({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ elly?: string }>;
}) {
  const { locale, id } = await params;
  const { elly } = await searchParams;

  const usuario = await requerirPermiso("expedientes.postular");
  const conElly = usuarioTienePermiso(usuario, "ia.usar");
  const [t, { candidato, esDirector, usuarioId }, liceos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    candidatoReclutamiento(id),
    liceosParaReclutar(),
    mensajesCliente(["habitudes", "records", "appUi", "entrevistaElly", "guiaEntrevista"]),
  ]);

  if (!candidato) notFound();
  const editable = candidato.estado === "entrevistado" || candidato.estado === "reclutado" || (esDirector && candidato.estado === "postulado");

  if (!editable) redirect({ href: `/habitudes/visitas/reclutamiento/${id}`, locale });

  return (
    <PageContainer className="max-w-3xl space-y-6">
      <PageHeader
        title={t("editTitle", { name: candidato.nombre })}
        breadcrumb={[
          { etiqueta: t("breadcrumb"), href: "/habitudes/visitas/reclutamiento" },
          { etiqueta: candidato.nombre, href: `/habitudes/visitas/reclutamiento/${id}` },
          { etiqueta: t("editBtn") },
        ]}
      />
      <NextIntlClientProvider messages={mensajes}>
        <AsistenteReclutamiento
          usuarioId={usuarioId}
          idioma={usuario.idioma}
          conElly={conElly}
          abrirElly={conElly && elly === "1"}
          id={candidato.id} fichaInicial={candidato.ficha} liceos={liceos} precalificacion={null} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
