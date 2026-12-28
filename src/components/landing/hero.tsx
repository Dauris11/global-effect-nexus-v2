import { getImageProps } from "next/image";
import { ChevronDown, ChevronRight, Download } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { HeroCarrusel } from "@/components/landing/hero-carrusel";
import { HeroMedia } from "@/components/landing/hero-media";
import { BotonPausaHero } from "@/components/landing/hero-movimiento";
import { CONTENEDOR } from "@/components/landing/piezas";
import { SeccionAcceso } from "@/components/landing/seccion-acceso";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import type { AnuncioPortada, FondoPortada } from "@/lib/landing";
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
 * El fondo (video o foto) y los anuncios que pasan por encima se configuran en `/configuracion/anuncios` (0229). Sin
 * anuncios activos no hay carrusel: solo la portada.
 *
 * Media: el póster (primer fotograma del video, AVIF en escritorio) es el LCP y queda debajo; `HeroMedia` monta el
 * video encima cuando el hilo queda libre, salvo con ahorro de datos o movimiento reducido.
 */
/** El encuadre del video original: lo que sobra se recorta por la esquina donde traía la marca de agua. */
const ENCUADRE_ORIGINAL = "lg:object-[0%_15%]";

export async function Hero({ idioma, fondo, anuncios }: { idioma: "es" | "en"; fondo: FondoPortada; anuncios: AnuncioPortada[] }) {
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
  const conVideo = fondo.tipo === "video";
  const textosPausa = { pausar: t("heroPause"), reproducir: t("heroPlay") };

  const principal = (
    <div className="max-w-[820px]">
      <h1
        id="hero-titulo"
        className="text-[clamp(38px,6.4vw,80px)] leading-[1.02] font-bold tracking-[-0.035em] text-balance"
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
        <Link href="/login" className={variantesBoton({ size: "lg", className: "boton-barrido group/cta" })}>
          {t("heroCta")}
          <ChevronRight className="transition-transform duration-[160ms] ease-[var(--landing-ease)] group-hover/cta:translate-x-[3px] motion-reduce:transition-none motion-reduce:group-hover/cta:translate-x-0" />
        </Link>

        {/* Cristal sobre el video: el hero es siempre oscuro, así que el botón no cambia con el tema. */}
        <a
          href="#preguntas"
          className={variantesBoton({
            variant: "secondary",
            size: "lg",
            className: "boton-barrido boton-barrido-claro boton-cristal backdrop-blur-md",
          })}
        >
          {t("heroFaqCta")}
        </a>

        {/* En el teléfono no se instala: allí no ocupa sitio. */}
        <a
          href="#descargar"
          className={variantesBoton({
            variant: "secondary",
            size: "lg",
            className: "boton-barrido boton-barrido-claro boton-cristal backdrop-blur-md max-md:hidden",
          })}
        >
          <Download aria-hidden />
          {t("heroDescargar")}
        </a>
      </div>
    </div>
  );

  return (
    <>
      {/* React 19 sube estos `<link>` al `<head>`: cada ancho pide solo su imagen. */}
      {fondo.foto ? (
        <link rel="preload" as="image" href={fondo.foto} fetchPriority="high" />
      ) : (
        <>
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
        </>
      )}
      <section
        aria-labelledby="hero-titulo"
        // `svh`: en el móvil la barra del navegador no tapa los accesos de abajo.
        className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-brand-950 text-white"
      >
        {fondo.foto ? (
          // Ya viene reducida desde el panel; es el LCP y no pasa por el optimizador de imágenes.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fondo.foto} alt="" fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover" />
        ) : (
          <picture>
            <source media="(min-width: 1024px)" srcSet="/media/landing/hero-desktop-poster.avif" type="image/avif" />
            <source media="(min-width: 1024px)" srcSet="/media/landing/hero-desktop-poster.jpg" type="image/jpeg" />
            <img {...movil} alt={movil.alt} className={`absolute inset-0 -z-20 size-full object-cover object-center ${ENCUADRE_ORIGINAL}`} />
          </picture>
        )}

        {conVideo && (
          <HeroMedia
            mp4={fondo.video ?? "/media/landing/hero-desktop.mp4"}
            webm={fondo.video ? undefined : "/media/landing/hero-desktop.webm"}
            poster={fondo.foto ?? "/media/landing/hero-desktop-poster.jpg"}
            className={fondo.video ? undefined : ENCUADRE_ORIGINAL}
          />
        )}
        {(conVideo || anuncios.length > 0) && <BotonPausaHero textos={textosPausa} />}

        <div aria-hidden className="hero-capa absolute inset-0 -z-10" />

        {/* El alto de la barra fija (68 px) se reserva arriba para que el titular nunca quede debajo. */}
        <div className={cn(CONTENEDOR, "flex flex-1 flex-col pt-[68px]")}>
          {anuncios.length > 0 ? (
            <HeroCarrusel
              anuncios={anuncios}
              textos={{
                region: t("heroAnuncios"),
                anterior: t("heroAnterior"),
                siguiente: t("heroSiguiente"),
                ir: Array.from({ length: anuncios.length + 1 }, (_, i) => t("heroIrA", { n: i + 1, total: anuncios.length + 1 })),
              }}
            >
              {principal}
            </HeroCarrusel>
          ) : (
            <div className="flex flex-1 flex-col justify-center py-10 md:py-16">{principal}</div>
          )}

          <div className="hero-in pb-12 md:pb-14" style={{ "--paso": palabras.length + 4 } as React.CSSProperties}>
            <SeccionAcceso idioma={idioma} />

            <a
              href="#perfiles"
              aria-label={t("heroSeguir")}
              className="mx-auto mt-3 hidden size-10 items-center justify-center rounded-full text-white/70 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none md:flex"
            >
              <ChevronDown className="hero-flecha size-5" />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
