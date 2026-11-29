import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaDetalleMensual } from "@/components/contabilidad/presupuesto/vista-detalle-mensual";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { usuarioTienePermiso } from "@/lib/rbac";
import { obtenerDetalleMensualArea } from "@/server/contabilidad/presupuesto/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; generalId: string; tipoId: string }>;
}): Promise<Metadata> {
  const { locale, generalId, tipoId } = await params;
  const [t, detalle] = await Promise.all([
    getTranslations({ locale, namespace: "contab.presupuesto" }),
    esUuid(generalId) && esUuid(tipoId)
      ? obtenerDetalleMensualArea(generalId, tipoId, "gasto")
      : Promise.resolve(null),
  ]);
  return {
    title: detalle
      ? `${detalle.tipo.nombre} · ${detalle.general.anio}`
      : t("presupuestoGasto"),
  };
}

export default async function PaginaDetalleMensualGasto({
  params,
}: {
  params: Promise<{ locale: string; generalId: string; tipoId: string }>;
}) {
  const { generalId, tipoId } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId) || !esUuid(tipoId)) notFound();

  const [detalle, mensajes] = await Promise.all([
    obtenerDetalleMensualArea(generalId, tipoId, "gasto"),
    mensajesCliente(["contab", "estados", "common"]),
  ]);
  if (!detalle) notFound();

  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  return (
    <PageContainer className="animate-entrada">
      <NextIntlClientProvider messages={mensajes}>
        <VistaDetalleMensual detalle={detalle} puedeRegistrar={puedeRegistrar} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
