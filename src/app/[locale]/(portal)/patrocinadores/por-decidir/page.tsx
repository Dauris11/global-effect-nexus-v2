import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PatrociniosPorDecidir } from "@/components/patrocinadores/patrocinios-por-decidir";
import { variantesBoton } from "@/components/ui/button-variantes";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirPermiso } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { patrociniosPorDecidir } from "@/server/patrocinadores/decisiones";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "patrociniosPorDecidir" });

  return { title: t("titulo") };
}

/**
 * Qué se hace con el patrocinio de quien salió de la Fundación (28 dic 2026). Lo decide el dueño; por eso la pantalla explica
 * primero qué es un patrocinio y qué pasa con cada respuesta. Qué situaciones llegan aquí se elige en Configuración › Parámetros.
 */
export default async function PaginaPatrociniosPorDecidir({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await requerirPermiso("patrocinios.decidir");
  const [t, filas, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "patrociniosPorDecidir" }),
    patrociniosPorDecidir(),
    mensajesExtra(["patrociniosPorDecidir", "estados"]),
  ]);
  const esOwner = usuario.rolReal === "owner";

  return (
    <PageContainer className="space-y-6 pb-10">
      <PageHeader
        title={t("titulo")}
        secondaryActions={
          esOwner && (
            <Link href="/configuracion/parametros" className={variantesBoton({ variant: "outline", size: "sm" })}>
              {t("ajustar")}
            </Link>
          )
        }
      />

      <dl className="grid gap-x-8 gap-y-4 md:grid-cols-3">
        {(["queEs", "siMantiene", "siCierra"] as const).map((k) => (
          <div key={k} className="space-y-1">
            <dt className="text-label font-semibold text-tinta">{t(k)}</dt>
            <dd className="text-body text-tinta-2">{t(`${k}Texto`)}</dd>
          </div>
        ))}
      </dl>

      <TextosDePantalla messages={mensajes}>
        <PatrociniosPorDecidir filas={filas.map((f) => ({ ...f, desde: fechaLarga(`${f.desde}T12:00:00Z`, locale === "en" ? "en" : "es") }))} puedeDecidir={esOwner} />
      </TextosDePantalla>
    </PageContainer>
  );
}
