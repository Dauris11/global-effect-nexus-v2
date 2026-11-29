import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaDetalleMensual } from "@/components/contabilidad/presupuesto/vista-detalle-mensual";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { esCategoriaPresupuesto } from "@/lib/contabilidad/presupuesto";
import { usuarioTienePermiso } from "@/lib/rbac";
import { obtenerDetalleMensualArea } from "@/server/contabilidad/presupuesto/consultas";

type Parametros = { locale: string; generalId: string; categoria: string; tipoId: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Parametros>;
}): Promise<Metadata> {
  const { locale, generalId, categoria, tipoId } = await params;
  const t = await getTranslations({ locale, namespace: "contab.presupuesto" });
  if (!esCategoriaPresupuesto(categoria)) return { title: t("titulo") };
  const detalle =
    esUuid(generalId) && esUuid(tipoId)
      ? await obtenerDetalleMensualArea(generalId, tipoId, categoria)
      : null;
  return {
    title: detalle
      ? `${detalle.tipo.nombre} · ${detalle.general.anio}`
      : categoria === "gasto"
        ? t("presupuestoGasto")
        : t("presupuestoIngreso"),
  };
}

export default async function PaginaDetalleMensual({
  params,
}: {
  params: Promise<Parametros>;
}) {
  const { generalId, categoria, tipoId } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId) || !esUuid(tipoId) || !esCategoriaPresupuesto(categoria)) notFound();

  const [detalle, mensajes] = await Promise.all([
    obtenerDetalleMensualArea(generalId, tipoId, categoria),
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
