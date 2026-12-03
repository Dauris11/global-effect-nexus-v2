import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { VisorRegistroActividad } from "@/components/actividad/visor-registro-actividad";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { parsearFiltrosActividad } from "@/lib/registro-actividad";
import { consultarRegistroActividad } from "@/server/actividad/registro";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "registroActividad" });

  return { title: t("title.contabilidad") };
}

/**
 * Registro de actividad específico del departamento de Contabilidad.
 * Lee exclusivamente `contabilidad.bitacora` (cadena SHA-256 antifraude),
 * lecturas sensibles y exportaciones de libros/reportes.
 */
export default async function PaginaRegistroActividadContabilidad({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requerirPermiso("contabilidad.leer");

  const sp = await searchParams;
  const filtro = parsearFiltrosActividad(sp);
  const [datos, mensajes] = await Promise.all([
    consultarRegistroActividad("contabilidad", filtro),
    mensajesCliente(["registroActividad", "roles"]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <VisorRegistroActividad
        modo="contabilidad"
        rutaBase="/contabilidad/registro-de-actividad"
        filtroInicial={filtro}
        datos={datos}
      />
    </NextIntlClientProvider>
  );
}
