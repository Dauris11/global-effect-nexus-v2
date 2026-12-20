import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { notFound } from "next/navigation";
import Script from "next/script";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { AplicadorApariencia } from "@/components/apariencia/aplicador-apariencia";
import { ToastProvider } from "@/components/app/toaster";
import { mensajesPublicos } from "@/i18n/mensajes-cliente";
import { routing } from "@/i18n/routing";
import { SCRIPT_APARIENCIA } from "@/lib/apariencia";
import { BLANCO } from "@/lib/paleta";

import "../globals.css";

/**
 * Plus Jakarta Sans es la familia del sistema (`docs/ux-rules.md`), en 400/500/600/700.
 * Se expone como `--font-jakarta`, que es lo que lee `--font-sans` en `globals.css`.
 * IBM Plex Mono queda SOLO para códigos y folios (AS-000063, CE-000023, cédulas).
 */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "common" });

  return {
    title: {
      default: t("appName"),
      template: `%s · ${t("appName")}`,
    },
    description: t("foundation"),
    // Añadida a la pantalla de inicio de un iPhone, se abre sin la barra del
    // navegador, como una app.
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: t("appName"),
    },
  };
}

/**
 * Color de la barra del sistema (blanco, como el lienzo) y `viewport-fit:
 * cover`, que deja dibujar hasta el borde del iPhone: sin él no existen las
 * variables `safe-area-inset-*` que usa la barra inferior.
 */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BLANCO },
    { media: "(prefers-color-scheme: dark)", color: "#0d0c0c" },
  ],
  viewportFit: "cover",
};

export default async function LayoutRaiz({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // El proxy ya normaliza el idioma, pero una URL escrita a mano como /de
  // llegaría hasta aquí; sin esta comprobación se renderizaría sin mensajes.
  if (!hasLocale(routing.locales, locale)) notFound();

  // Fija el idioma para esta petición sin leer cabeceras: es lo que permite servir `/` desde caché (ISR).
  setRequestLocale(locale);

  // Solo lo que usan las rutas públicas: el portal pone el juego completo en su propio layout, así el login
  // y la portada no cargan los textos de todos los módulos.
  const messages = await mensajesPublicos();

  return (
    <html lang={locale} className={`${jakarta.variable} ${plexMono.variable}`} suppressHydrationWarning>
      <body>
        {/* Antes de pintar: sin esto la página sale clara un instante y luego se oscurece. React 19 no
            deja poner un `<script>` a mano en un componente; `beforeInteractive` lo sube al `<head>`. */}
        <Script id="apariencia" strategy="beforeInteractive">
          {SCRIPT_APARIENCIA}
        </Script>
        {/* Marca que hay JavaScript: la portada solo oculta contenido para revelarlo (`.rv`) bajo `html.js`,
            así que sin JS (o si este script falla) todo se ve. Va antes de pintar para no parpadear. */}
        <Script id="marca-js" strategy="beforeInteractive">
          {"document.documentElement.classList.add('js')"}
        </Script>
        <AplicadorApariencia />
        <NextIntlClientProvider messages={messages}>
          <ToastProvider>{children}</ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
