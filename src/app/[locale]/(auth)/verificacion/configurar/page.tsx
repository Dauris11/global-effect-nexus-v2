import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { CabeceraAcceso } from "@/components/auth/cabecera-acceso";
import { ConfigurarSegundoPaso } from "@/components/auth/segundo-paso";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { redirigir } from "@/i18n/navigation";
import { obtenerUsuarioActual } from "@/lib/auth";
import { exigeSegundoPaso } from "@/lib/segundo-paso";
import { metodoDe } from "@/server/auth/segundo-paso";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "segundoPaso" });

  return { title: t("configurarTitulo") };
}

/** Primera vez: elegir app de autenticación (QR) o código por correo. Con método ya elegido, a verificar. */
export default async function PaginaConfigurarSegundoPaso({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await obtenerUsuarioActual();

  if (!usuario) redirigir("/login", locale);
  if (!exigeSegundoPaso(usuario.rolReal)) redirigir("/inicio", locale);
  if (await metodoDe(usuario.realId)) redirigir("/verificacion", locale);

  const [t, mensajes] = await Promise.all([getTranslations({ locale, namespace: "segundoPaso" }), mensajesCliente(["segundoPaso"])]);

  return (
    <div className="space-y-6">
      <CabeceraAcceso titulo={t("configurarTitulo")} subtitulo={t("configurarSubtitulo")} />
      <NextIntlClientProvider messages={mensajes}>
        <ConfigurarSegundoPaso />
      </NextIntlClientProvider>
    </div>
  );
}
