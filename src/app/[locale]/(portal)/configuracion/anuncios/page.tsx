import type { Metadata } from "next";
import { ExternalLink } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { AnunciosHero } from "@/components/configuracion/anuncios-hero";
import { FondoHero } from "@/components/configuracion/fondo-hero";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { anunciosParaAdmin, fondoDePortada } from "@/server/landing/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "announcements" });

  return { title: t("title") };
}

/**
 * Anuncios del hero de la portada y el fondo que se ve debajo (video o foto).
 *
 * Entra quien tenga `landing.administrar`, el permiso que la migración 0015 creó
 * para esto y asignó a `admin` y `owner`. Se comprueba por permiso y no
 * por rol porque es la base la que decide quién edita la cara pública del
 * sistema, no una lista escrita aquí.
 */
export default async function PaginaAnunciosLanding({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  await requerirPermiso("landing.administrar");

  const [t, anuncios, fondo, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "announcements" }),
    anunciosParaAdmin(),
    fondoDePortada(),
    // `AnunciosHero` es cliente y usa `useTranslations("announcements")`, un
    // espacio que el proveedor del layout no manda al navegador: solo lleva los
    // cuatro del armazón. Sin esto la pantalla sale con las claves en crudo.
    // Los anidados REEMPLAZAN el subárbol, así que van los base también.
    mensajesCliente(["announcements"]),
  ]);

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        title={t("title")}
        secondaryActions={
          <Button asChild variant="secondary" size="sm">
            <Link href="/" target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" />
              {t("openHome")}
            </Link>
          </Button>
        }
      />

      <NextIntlClientProvider messages={mensajes}>
        <div className="space-y-8">
          <AnunciosHero anuncios={anuncios} />
          <FondoHero fondo={fondo} />
        </div>
      </NextIntlClientProvider>
    </div>
  );
}
