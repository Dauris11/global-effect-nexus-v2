import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { VisorRegistroActividad } from "@/components/actividad/visor-registro-actividad";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso, requerirRol } from "@/lib/auth";
import { parsearFiltrosActividad } from "@/lib/registro-actividad";
import { consultarRegistroActividad } from "@/server/actividad/registro";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "registroActividad" });

  return { title: t("title.general") };
}

/**
 * Registro de actividad general del portal (propietarios y administración).
 * Muestra acciones del panel ERP, sesiones e interacciones de portales y
 * su exportación a Excel, CSV y PDF. En Reportes va sin la pestaña de gráficos (dic 2026: el reporte es la tabla).
 */
export default async function PaginaRegistroActividadGeneral({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requerirRol(["admin", "owner"]);
  await requerirPermiso("operaciones.leer");

  const sp = await searchParams;
  const filtro = parsearFiltrosActividad(sp);
  const [datos, mensajes] = await Promise.all([
    consultarRegistroActividad("general", filtro),
    mensajesCliente(["registroActividad", "roles"]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <VisorRegistroActividad
        modo="general"
        rutaBase="/reportes/registro-de-actividad"
        filtroInicial={filtro}
        datos={datos}
        sinGraficos
      />
    </NextIntlClientProvider>
  );
}
