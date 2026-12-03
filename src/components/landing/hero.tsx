import { getImageProps } from "next/image";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { HeroMedia } from "@/components/landing/hero-media";
import { CONTENEDOR } from "@/components/landing/piezas";
import { SeccionAcceso } from "@/components/landing/seccion-acceso";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Hero de la portada: video a pantalla completa, de borde a borde, con una capa oscura plana encima,
 * la barra transparente por arriba y los accesos rápidos abajo, dentro del mismo video.
 *
 * Los accesos viven DENTRO del hero y no debajo: quien entra a inscribirse al comedor o a ver la
 * guagua los tiene en la primera pantalla, en el teléfono también, sin tener que bajar.
 *
 * Es lo ÚNICO que lleva `<h1>`. El texto es de servidor y se ve sin JavaScript; las palabras entran
 * escalonadas con CSS (`hero-in`), que solo existe bajo `html.js` y sin «reducir movimiento».
 *
 * La capa es un color plano (`.hero-capa`, landing.css) y no un degradado: oscurece todo el fotograma
 * por igual para que el blanco se lea ≥ 4,5:1 en cualquier punto, también los accesos de abajo.
 *
 * Media: el póster (primer fotograma del video, AVIF en escritorio) es el LCP y queda debajo; `HeroMedia` monta el
 * video encima cuando el hilo queda libre, salvo con ahorro de datos o movimiento reducido.
 */
export async function Hero({ idioma }: { idioma: "es" | "en" }) {
  const t = await getTranslations("landing");

  const { props: movil } = getImageProps({
    // El primer fotograma del video: lo que se ve antes de que cargue es lo mismo que después.
    src: "/media/landing/hero-desktop-poster.jpg",
    alt: t("heroImageAlt"),
    fill: true,
    sizes: "100vw",
    quality: 72,
    // Sin `preload` de Next: precargaría la foto móvil también en escritorio. Abajo se precarga SOLO
    // la imagen que corresponde a cada ancho.
    fetchPriority: "high",
  });

  const palabras = t("heroTitle").split(" ");

  return (
    <>
      {/* React 19 sube estos `<link>` al `<head>`: cada ancho pide solo su imagen. */}
      <link
        rel="preload"
        as="image"
        media="(max-width: 1023px)"
        href={movil.src}
        imageSrcSet={movil.srcSet}
        imageSizes="100vw"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        media="(min-width: 1024px)"
        href="/media/landing/hero-desktop-poster.avif"
        type="image/avif"
        fetchPriority="high"
      />
      <section
        aria-labelledby="hero-titulo"
        // `svh`: en el móvil la barra del navegador no tapa los accesos de abajo.
        className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-brand-950 text-white"
      >
        <picture>
          <source media="(min-width: 1024px)" srcSet="/media/landing/hero-desktop-poster.avif" type="image/avif" />
          <source media="(min-width: 1024px)" srcSet="/media/landing/hero-desktop-poster.jpg" type="image/jpeg" />
          <img {...movil} alt={movil.alt} className="absolute inset-0 -z-20 size-full object-cover" />
        </picture>

        <HeroMedia
          mp4="/media/landing/hero-desktop.mp4"
          webm="/media/landing/hero-desktop.webm"
          poster="/media/landing/hero-desktop-poster.jpg"
          textos={{ pausar: t("heroPause"), reproducir: t("heroPlay") }}
        />

        <div aria-hidden className="hero-capa absolute inset-0 -z-10" />

        {/* El alto de la barra fija (68 px) se reserva arriba para que el titular nunca quede debajo. */}
        <div className={cn(CONTENEDOR, "flex flex-1 flex-col pt-[68px]")}>
          <div className="flex flex-1 flex-col justify-center py-10 md:py-16">
            <div className="max-w-[820px]">
              <span className="hero-in inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[13px] font-semibold backdrop-blur-md">
                <span aria-hidden className="landing-vivo relative size-2 rounded-full bg-brand-300 text-brand-300" />
                {t("heroTag")}
              </span>

              <h1
                id="hero-titulo"
                className="mt-5 text-[clamp(38px,6.4vw,80px)] leading-[1.02] font-bold tracking-[-0.035em] text-balance"
              >
                {palabras.map((palabra, i) => (
                  <span key={i}>
                    <span className="hero-in inline-block" style={{ "--paso": i + 1 } as React.CSSProperties}>
                      {palabra}
                    </span>{" "}
                  </span>
                ))}
              </h1>

              <div
                className="hero-in mt-8 flex flex-wrap gap-3"
                style={{ "--paso": palabras.length + 2 } as React.CSSProperties}
              >
                <Link href="/login" className={variantesBoton({ size: "lg", className: "group/cta" })}>
                  {t("heroCta")}
                  <ChevronRight className="transition-transform duration-[160ms] ease-[var(--landing-ease)] group-hover/cta:translate-x-[3px] motion-reduce:transition-none motion-reduce:group-hover/cta:translate-x-0" />
                </Link>

                {/* Cristal sobre el video: el hero es siempre oscuro, así que el botón no cambia con el tema. */}
                <a
                  href="#preguntas"
                  className={variantesBoton({
                    variant: "secondary",
                    size: "lg",
                    className: "border-white/30! bg-white/10! text-white! backdrop-blur-md enabled:hover:bg-white/20!",
                  })}
                >
                  {t("heroFaqCta")}
                </a>
              </div>
            </div>
          </div>

          <div className="hero-in pb-6 md:pb-8" style={{ "--paso": palabras.length + 4 } as React.CSSProperties}>
            <SeccionAcceso idioma={idioma} />

            <a
              href="#perfiles"
              aria-label={t("heroSeguir")}
              className="mx-auto mt-5 hidden size-10 items-center justify-center rounded-full text-white/70 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none md:flex"
            >
              <ChevronDown className="hero-flecha size-5" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
