import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { CombustibleChofer } from "@/components/transporte/combustible-chofer";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cargasRecientes, rendimientoPorMes, ultimoOdometro } from "@/server/transporte/combustible";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "transport.combustible" });

  return { title: t("titulo") };
}

/** Combustible y odómetro de la guagua (0211): solo registro, sin pagos. */
export default async function PaginaCombustible() {
  const usuario = await requerirPermiso("transporte.operar");
  // Quien gestiona el transporte ve las cargas de todos; el chofer, las suyas.
  const gestiona = usuarioTienePermiso(usuario, "transporte.gestionar");
  const [t, cargas, rendimiento, ultimo, mensajes] = await Promise.all([
    getTranslations("transport.combustible"),
    cargasRecientes(gestiona ? null : usuario.id),
    rendimientoPorMes(),
    ultimoOdometro(),
    mensajesCliente(["transport", "estados"]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <div className="mx-auto max-w-3xl animate-entrada space-y-6 py-4 pb-24 md:pb-4">
        <PageHeader title={t("titulo")} />
        <CombustibleChofer cargas={cargas} rendimiento={rendimiento} ultimoOdometro={ultimo} hoy={claveDia()} verChofer={gestiona} />
      </div>
    </NextIntlClientProvider>
  );
}
