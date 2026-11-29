import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaPresupuestoGeneral } from "@/components/contabilidad/presupuesto/vista-presupuesto-general";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { usuarioTienePermiso } from "@/lib/rbac";
import { obtenerPresupuestoGeneral } from "@/server/contabilidad/presupuesto/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; generalId: string }>;
}): Promise<Metadata> {
  const { locale, generalId } = await params;
  const [t, general] = await Promise.all([
    getTranslations({ locale, namespace: "contab.presupuesto" }),
    esUuid(generalId) ? obtenerPresupuestoGeneral(generalId) : Promise.resolve(null),
  ]);
  return { title: general ? `${general.titulo} (${general.anio})` : t("titulo") };
}

export default async function PaginaPresupuestoGeneral({
  params,
}: {
  params: Promise<{ locale: string; generalId: string }>;
}) {
  const { generalId } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId)) notFound();

  const [general, mensajes] = await Promise.all([
    obtenerPresupuestoGeneral(generalId),
    mensajesCliente(["contab", "estados", "common"]),
  ]);
  if (!general) notFound();

  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  return (
    <PageContainer className="animate-entrada">
      <NextIntlClientProvider messages={mensajes}>
        <VistaPresupuestoGeneral general={general} puedeRegistrar={puedeRegistrar} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
