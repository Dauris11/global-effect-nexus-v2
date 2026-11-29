import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaPresupuestosGenerales } from "@/components/contabilidad/presupuesto/vista-presupuestos-generales";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarPresupuestosGenerales } from "@/server/contabilidad/presupuesto/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.presupuesto" });
  return { title: t("titulo") };
}

export default async function PaginaPresupuesto() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");
  const anioActual = Number(claveDia().slice(0, 4)) || 2026;

  const [generales, mensajes] = await Promise.all([
    listarPresupuestosGenerales(),
    mensajesCliente(["contab", "estados", "common"]),
  ]);

  return (
    <PageContainer className="animate-entrada">
      <NextIntlClientProvider messages={mensajes}>
        <VistaPresupuestosGenerales
          generales={generales}
          anioActual={anioActual}
          puedeRegistrar={puedeRegistrar}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
