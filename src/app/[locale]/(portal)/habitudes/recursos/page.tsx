import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { HubRecursos } from "@/components/habitudes/hub-recursos";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarRecursosHabitudes } from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes" });

  return { title: t("tabResources") };
}

/** Hub de Recursos de Habitudes: buscador, filtros por categoría y vista previa de materiales. */
export default async function PaginaRecursosHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.recursos.leer");
  const [t, recursos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes" }),
    listarRecursosHabitudes(),
    mensajesCliente(["habitudes"]),
  ]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader title={t("tabResources")} subtitle={t("pageSubtitle")} />
      <NextIntlClientProvider messages={mensajes}>
        <HubRecursos
          recursosIniciales={recursos}
          puedeSubir={usuarioTienePermiso(usuario, "habitudes.recursos.subir")}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
