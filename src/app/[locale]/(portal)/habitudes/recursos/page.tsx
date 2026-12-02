import type { Metadata } from "next";
import { Camera, UserPlus } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { HubRecursos } from "@/components/habitudes/hub-recursos";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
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
      <PageHeader
        title={t("tabResources")}
        subtitle={t("pageSubtitle")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {usuarioTienePermiso(usuario, "habitudes.evidencias.subir") && (
              <Link href="/habitudes/visitas/nueva" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Camera className="size-4" aria-hidden />
                {t("tabLogVisitShort")}
              </Link>
            )}
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/reclutamiento?nuevo=1" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {t("recruitment.newBtn")}
              </Link>
            )}
          </div>
        }
      />
      <NextIntlClientProvider messages={mensajes}>
        <HubRecursos
          recursosIniciales={recursos}
          puedeSubir={usuarioTienePermiso(usuario, "habitudes.recursos.subir")}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
