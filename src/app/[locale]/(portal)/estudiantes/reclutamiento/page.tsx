import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PestanasEnlace } from "@/components/app/pestanas-enlace";
import { PasoEnLote } from "@/components/expedientes/paso-en-lote";
import { TableroReclutamiento } from "@/components/expedientes/tablero-reclutamiento";
import { academiasParaSelector } from "@/server/academias/consultas";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { tableroEmbudo } from "@/server/expedientes/embudo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "records.embudo" });

  return { title: t("titulo") };
}

/**
 * Estudiantes › Reclutamiento (dic 2026): el camino de reclutado a becado activo como tablero. Lo ve quien lee
 * expedientes; mueve quien los edita (Administración), porque cada paso es su decisión tras evaluar en persona.
 */
export default async function PaginaTableroReclutamiento({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ vista?: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("expedientes.leer");
  const puedeMover = usuarioTienePermiso(usuario, "expedientes.escribir");
  // Pasar en lote (reunión del 20 dic 2026) solo lo ve quien puede mover; los demás se quedan en el tablero.
  const enLote = puedeMover && (await searchParams).vista === "lote";
  const [t, tarjetas, mensajes, academias] = await Promise.all([
    getTranslations({ locale, namespace: "records.embudo" }),
    tableroEmbudo(),
    mensajesCliente(["records", "appUi"]),
    enLote ? academiasParaSelector() : Promise.resolve([]),
  ]);

  return (
    <PageContainer className="max-w-none space-y-5">
      <PageHeader title={t("titulo")} />
      {puedeMover && (
        <PestanasEnlace
          etiqueta={t("titulo")}
          actual={enLote ? "lote" : "tablero"}
          pestanas={[
            { clave: "tablero", href: "/estudiantes/reclutamiento", etiqueta: t("vistaTablero") },
            { clave: "lote", href: "/estudiantes/reclutamiento?vista=lote", etiqueta: t("vistaLote") },
          ]}
        />
      )}
      <NextIntlClientProvider messages={mensajes}>
        {enLote ? (
          <PasoEnLote tarjetas={tarjetas} academias={academias.filter((a) => a.estado !== "inactiva").map(({ id, nombre }) => ({ id, nombre }))} />
        ) : (
          <TableroReclutamiento tarjetas={tarjetas} puedeMover={puedeMover} />
        )}
      </NextIntlClientProvider>
    </PageContainer>
  );
}
