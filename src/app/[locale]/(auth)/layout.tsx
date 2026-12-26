import type { Metadata } from "next";
import { ChevronLeft } from "@/components/ui/icon";
import { headers } from "next/headers";
import Image from "next/image";
import { getTranslations } from "next-intl/server";

import "@/components/auth/auth.css";
import { CampoParticulas } from "@/components/auth/campo-particulas";
import { MarcoApp } from "@/components/auth/marco-app";
import { Link } from "@/i18n/navigation";
import { esAppDeEscritorio } from "@/lib/app-escritorio";

/** Las pantallas de acceso no se indexan (GS-01: login y áreas privadas con `noindex`). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Marco de las pantallas de acceso (login, recuperar, contraseña nueva). Sin barra lateral ni
 * superior, porque aquí todavía no hay rol.
 *
 * Una sola foto y un solo DOM para los dos tamaños: en escritorio es la columna derecha (la
 * frase de la Fundación encima del velo) y en móvil se queda en una banda de 160 px sobre el
 * formulario, sin la frase. `lg:order-2` la manda a la derecha sin duplicar la imagen, que
 * descargaría la foto dos veces.
 *
 * «Volver al inicio» vive aquí y solo aquí, arriba a la izquierda de la columna del formulario:
 * las páginas no lo repiten. El formulario se centra en vertical dentro de su columna.
 *
 * La app de escritorio lleva su propio marco. Se decide en el servidor para que no asome antes el de la web.
 */
export default async function LayoutAuth({ children }: { children: React.ReactNode }) {
  if (esAppDeEscritorio((await headers()).get("user-agent"))) return <MarcoApp>{children}</MarcoApp>;

  const t = await getTranslations("auth");

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-background lg:grid-cols-2 lg:grid-rows-1">
      <aside className="relative h-16 overflow-hidden sm:h-40 bg-marca-950 lg:order-2 lg:h-auto">
        {/* Decorativa: la frase que la acompaña ya dice de qué va la pantalla. */}
        <Image
          src="/media/landing/hero-mobile.jpg"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover"
        />
        <div aria-hidden className="auth-velo absolute inset-0" />
        <div className="absolute inset-x-0 bottom-0 hidden p-12 text-white lg:block">
          <p className="max-w-[420px] text-[28px] leading-tight font-semibold tracking-tight">{t("heroQuote")}</p>
          <p className="mt-3 text-sm text-white/85">{t("heroCaption")}</p>
        </div>
      </aside>

      <main className="relative flex flex-col px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-12 sm:py-6 lg:order-1 overflow-hidden">
        {/* Trazos que reaccionan al puntero: decorativo, debajo del formulario. */}
        <CampoParticulas />
        <div className="relative z-10">
          <Link
            href="/"
            className="-my-1 -ml-2.5 inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-sm font-medium text-tinta-2 transition-colors hover:bg-muted hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ChevronLeft className="size-4" aria-hidden />
            {t("backHome")}
          </Link>
        </div>

        <div className="relative z-10 flex flex-1 items-start justify-center py-4 sm:items-center sm:py-8">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
