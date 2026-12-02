import type { Metadata } from "next";
import { Palette } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SelectorApariencia } from "@/components/apariencia/selector-apariencia";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "profile.appearance" });

  return { title: t("title") };
}

/**
 * Apariencia del portal dentro de Configuración (tema y color de acento por navegador).
 */
export default async function PaginaConfiguracionApariencia({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requerirUsuario();

  const [t, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "profile.appearance" }),
    mensajesCliente(["profile"]),
  ]);

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <EncabezadoPagina titulo={t("title")} subtitulo={t("description")} />

      <Card className="max-w-2xl rounded-card border-linea">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-tinta">
            <Palette className="size-4 text-marca-500" aria-hidden />
            {t("theme")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <NextIntlClientProvider messages={mensajes}>
            <SelectorApariencia />
          </NextIntlClientProvider>
        </CardContent>
      </Card>
    </div>
  );
}
