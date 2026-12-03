import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { VistaHistoricoNomina } from "@/components/contabilidad/nomina/vista-historico-nomina";
import { Button } from "@/components/ui/button";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { listarNominas } from "@/server/contabilidad/nomina/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.nomina.historico" });
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

/**
 * Nómina > Histórico: listado de nóminas pagadas y contabilizadas.
 * Permite reabrir la misma tabla de 11 columnas generada originalmente
 * y volver a descargar el archivo TXT de TSS SUIR Plus.
 */
export default async function PaginaHistoricoNomina({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requerirPermiso("contabilidad.nomina");

  const [t, tNomina, nominasPagadas, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "contab.nomina.historico" }),
    getTranslations({ locale, namespace: "contab.nomina" }),
    listarNominas({ estado: "pagada" }),
    mensajesCliente(["contab", "estados", "common", "appUi"]),
  ]);

  return (
    <PageContainer className="animate-entrada space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-tinta-2">
          <Link href="/contabilidad/nomina">
            <ChevronLeft className="size-4" />
            {tNomina("titulo")}
          </Link>
        </Button>

        <PageHeader title={t("titulo")} subtitle={t("subtitulo")} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <VistaHistoricoNomina nominas={nominasPagadas} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
