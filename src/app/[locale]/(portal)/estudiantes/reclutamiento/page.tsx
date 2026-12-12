import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { TableroReclutamiento } from "@/components/expedientes/tablero-reclutamiento";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { tableroEmbudo } from "@/server/expedientes/embudo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "records.embudo" });

  return { title: t("titulo") };
}

/**
 * Estudiantes › Reclutamiento (dic 2026): el camino de reclutado a becado activo como tablero. Lo ve quien lee
 * expedientes; mueve quien los edita (Administración), porque cada paso es su decisión tras evaluar en persona.
 */
export default async function PaginaTableroReclutamiento({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await requerirPermiso("expedientes.leer");
  const [t, tarjetas, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "records.embudo" }),
    tableroEmbudo(),
    mensajesCliente(["records"]),
  ]);

  return (
    <PageContainer className="max-w-none space-y-5">
      <PageHeader title={t("titulo")} />
      <NextIntlClientProvider messages={mensajes}>
        <TableroReclutamiento tarjetas={tarjetas} puedeMover={usuarioTienePermiso(usuario, "expedientes.escribir")} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
