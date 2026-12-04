import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { PanelIATokens } from "@/components/ejecutivo/panel-ia-tokens";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirRol } from "@/lib/auth";
import {
  consumoPorAgente,
  consumoPorDia,
  consumoPorModelo,
  consumoPorRol,
  consumoYLimitesPorUsuario,
  cuotas,
  desgloseConsumoIA,
  resumenDelMesDetalle,
} from "@/server/ia/consultas-admin";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("ia") };
}

/** Reportes › Uso de IA. Antes estaba repetido: pestaña de Reportes y bloque del resumen ejecutivo. */
export default async function ReporteUsoIA({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  // Owner y developer (`esRolTotal`), igual que la pestaña que reemplaza.
  await requerirRol(["owner"]);

  const [t, tm, mensajes, resumen, porDia, porRol, porAgente, porModelo, usuarios, listaCuotas, desglose] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    mensajesCliente(["executive", "roles", "iaAdmin"]),
    resumenDelMesDetalle(),
    consumoPorDia(30),
    consumoPorRol(),
    consumoPorAgente(),
    consumoPorModelo(),
    consumoYLimitesPorUsuario(),
    cuotas(),
    desgloseConsumoIA(),
  ]);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("ia")} intro={t("intro.ia")} />
      <NextIntlClientProvider messages={mensajes}>
        <PanelIATokens
          resumen={resumen}
          porDia={porDia}
          porRol={porRol}
          porAgente={porAgente}
          porModelo={porModelo}
          usuarios={usuarios}
          cuotasRol={listaCuotas}
          desglose={desglose}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
