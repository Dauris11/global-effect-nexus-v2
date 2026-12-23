import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PanelCombustible } from "@/components/transporte/panel-combustible";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cargasRecientes, choferesActivos, origenesCombustible, rendimientoPorMes, ultimoOdometro } from "@/server/transporte/combustible";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "transport.combustible" });

  return { title: t("titulo") };
}

/** Combustible de la guagua: lo registra contabilidad (0227) y descuenta el dinero (0228). */
export default async function PaginaCombustible() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const [t, cargas, choferes, rendimiento, ultimo, origenes, mensajes] = await Promise.all([
    getTranslations("transport.combustible"),
    cargasRecientes(),
    choferesActivos(),
    rendimientoPorMes(),
    ultimoOdometro(),
    origenesCombustible(),
    mensajesCliente(["transport", "estados"]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <PageContainer className="animate-entrada space-y-6">
        <PageHeader title={t("titulo")} />
        <PanelCombustible
          cargas={cargas}
          choferes={choferes}
          rendimiento={rendimiento}
          ultimoOdometro={ultimo}
          origenes={origenes}
          hoy={claveDia()}
          puedeRegistrar={usuarioTienePermiso(usuario, "contabilidad.registrar")}
          puedeAnular={usuarioTienePermiso(usuario, "contabilidad.aprobar")}
        />
      </PageContainer>
    </NextIntlClientProvider>
  );
}
