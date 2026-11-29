import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaPresupuestoAreas } from "@/components/contabilidad/presupuesto/vista-presupuesto-areas";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { esCategoriaPresupuesto } from "@/lib/contabilidad/presupuesto";
import { obtenerResumenPresupuesto } from "@/server/contabilidad/presupuesto/consultas";

type Parametros = { locale: string; generalId: string; categoria: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Parametros>;
}): Promise<Metadata> {
  const { locale, generalId, categoria } = await params;
  const t = await getTranslations({ locale, namespace: "contab.presupuesto" });
  if (!esCategoriaPresupuesto(categoria)) return { title: t("titulo") };
  const titulo = categoria === "gasto" ? t("presupuestoGasto") : t("presupuestoIngreso");
  const resumen = esUuid(generalId) ? await obtenerResumenPresupuesto(generalId, categoria) : null;
  return {
    title: resumen ? `${titulo} · ${resumen.general.titulo} (${resumen.general.anio})` : titulo,
  };
}

export default async function PaginaPresupuestoAreas({
  params,
}: {
  params: Promise<Parametros>;
}) {
  const { generalId, categoria } = await params;
  await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId) || !esCategoriaPresupuesto(categoria)) notFound();

  const [resumen, mensajes] = await Promise.all([
    obtenerResumenPresupuesto(generalId, categoria),
    mensajesCliente(["contab", "estados", "common"]),
  ]);
  if (!resumen) notFound();

  return (
    <PageContainer className="animate-entrada">
      <NextIntlClientProvider messages={mensajes}>
        <VistaPresupuestoAreas resumen={resumen} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
