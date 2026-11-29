import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaPresupuestoGasto } from "@/components/contabilidad/presupuesto/vista-presupuesto-gasto";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { obtenerResumenPresupuestoGasto } from "@/server/contabilidad/presupuesto/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; generalId: string }>;
}): Promise<Metadata> {
  const { locale, generalId } = await params;
  const [t, resumen] = await Promise.all([
    getTranslations({ locale, namespace: "contab.presupuesto" }),
    esUuid(generalId) ? obtenerResumenPresupuestoGasto(generalId) : Promise.resolve(null),
  ]);
  return {
    title: resumen
      ? `${t("presupuestoGasto")} · ${resumen.general.titulo} (${resumen.general.anio})`
      : t("presupuestoGasto"),
  };
}

export default async function PaginaPresupuestoGasto({
  params,
}: {
  params: Promise<{ locale: string; generalId: string }>;
}) {
  const { generalId } = await params;
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId)) notFound();

  const [resumen, mensajes] = await Promise.all([
    obtenerResumenPresupuestoGasto(generalId),
    mensajesCliente(["contab", "estados", "common"]),
  ]);
  if (!resumen) notFound();

  return (
    <PageContainer className="animate-entrada">
      <NextIntlClientProvider messages={mensajes}>
        <VistaPresupuestoGasto resumen={resumen} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
