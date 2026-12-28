"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Bus, Languages, Utensils } from "@/components/ui/icon";
import { useLocale } from "next-intl";

import { CONTENEDOR } from "@/components/landing/piezas";
import { Revelador } from "@/components/landing/revelador";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Encabezado fijo de la portada, 68 px, por encima del video del hero.
 *
 * Arriba es TRANSPARENTE: logo blanco, enlaces blancos y botones de cristal, porque debajo está el
 * video con su capa oscura. Al bajar más de 12 px pasa a superficie al 95 % con desenfoque, línea
 * inferior y el logo de cada tema; sin fondo, el texto de las secciones pasaría por debajo.
 *
 * Es `fixed` y no `sticky`: el hero ocupa toda la pantalla desde arriba y la barra flota encima, sin
 * empujarlo hacia abajo.
 *
 * Las anclas son `<a>` y no el `Link` de i18n: un ancla no cambia de ruta. En el móvil se ocultan
 * (no caben junto a los botones) y siguen en el pie.
 *
 * Este componente también monta `Revelador` (`useReveal`): es el único cliente que toda la portada
 * renderiza, y así las secciones de servidor no necesitan envoltorio.
 */

export function Navbar({
  enlaces,
  textos,
}: {
  enlaces: readonly { ancla: string; texto: string }[];
  textos: {
    acceder: string;
    accederCorto: string;
    logo: string;
    principal: string;
    comida?: string;
    transporte?: string;
    /** «English» desde el español y «Español» desde el inglés: el idioma al que se cambia. */
    otroIdioma: string;
  };
}) {
  const [bajado, setBajado] = useState(false);
  const locale = useLocale();
  const otro = locale === "en" ? "es" : "en";

  useEffect(() => {
    const alRodar = () => setBajado(window.scrollY > 12);

    alRodar();
    window.addEventListener("scroll", alRodar, { passive: true });

    return () => window.removeEventListener("scroll", alRodar);
  }, []);

  return (
    <>
    <Revelador />
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-[250ms] ease-[var(--landing-ease)] motion-reduce:transition-none",
        bajado ? "border-linea bg-surface/95 backdrop-blur-[10px]" : "border-transparent text-white",
      )}
    >
      <div className={cn(CONTENEDOR, "flex h-[68px] items-center gap-2 sm:gap-2.5 md:gap-6 lg:gap-3 xl:gap-6")}>
        <Link
          href="/"
          className={cn("flex shrink-0 items-center rounded-control focus-visible:ring-2 focus-visible:outline-none", bajado ? "focus-visible:ring-ring" : "focus-visible:ring-white")}
        >
          {/* Sobre el video, el logo blanco; al bajar, una versión por tema (texto oscuro y texto claro). */}
          {bajado ? (
            <>
              <Image src="/logo.webp" alt={textos.logo} width={720} height={157} priority className="logo-claro h-7 w-auto sm:h-9 md:h-10" />
              <Image src="/logo-dark.webp" alt={textos.logo} width={720} height={157} priority className="logo-oscuro h-7 w-auto sm:h-9 md:h-10" />
            </>
          ) : (
            <Image src="/logo-white.webp" alt={textos.logo} width={720} height={157} priority className="h-7 w-auto sm:h-9 md:h-10" />
          )}
        </Link>

        <nav aria-label={textos.principal} className="ml-auto hidden lg:flex xl:gap-1">
          {enlaces.map((enlace) => (
            <a
              key={enlace.ancla}
              href={`#${enlace.ancla}`}
              className={cn(
                "rounded-full px-1.5 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none xl:px-3",
                bajado ? "text-tinta-2 hover:bg-surface-2 hover:text-tinta focus-visible:ring-ring" : "text-white/85 hover:bg-white/10 hover:text-white focus-visible:ring-white",
              )}
            >
              {enlace.texto}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 lg:ml-0">
          {/* Accesos directos a Comida y Transporte. Por debajo de 360 px no caben junto a «Entrar», que es lo que no puede
              cortarse; allí siguen en los accesos del hero.
              En el teléfono salen al bajar: arriba del todo ya están esos mismos accesos. */}
          <Link
            href="/comida"
            aria-label={textos.comida ?? "Inscripción de comida"}
            title={textos.comida ?? "Comida"}
            className={cn(ICONO, bajado ? "max-[359px]:hidden" : "max-sm:hidden", bajado ? ICONO_SOLIDO : ICONO_CRISTAL)}
          >
            <Utensils className="size-[18px]" />
          </Link>

          <Link
            href="/transporte"
            aria-label={textos.transporte ?? "Transporte en vivo"}
            title={textos.transporte ?? "Transporte"}
            className={cn(ICONO, bajado ? "max-[359px]:hidden" : "max-sm:hidden", bajado ? ICONO_SOLIDO : ICONO_CRISTAL)}
          >
            <Bus className="size-[18px]" />
          </Link>

          {/* El idioma llega solo (navegador o país, ver `proxy.ts`); esto es para cambiarlo a mano.
              Es un `<a>` y no un `Link`: la carga completa hace que el proxy guarde la elección y no deja textos del
              idioma anterior en la caché del router. */}
          <a
            href={`/${otro}`}
            hrefLang={otro}
            aria-label={textos.otroIdioma}
            title={textos.otroIdioma}
            className={cn(ICONO, "w-auto min-w-9 gap-1.5 px-2 text-xs font-semibold uppercase sm:px-3", bajado ? ICONO_SOLIDO : ICONO_CRISTAL)}
          >
            <Languages aria-hidden className="size-[18px]" />
            <span className="hidden sm:inline">{otro}</span>
          </a>

          <Link href="/login" className={variantesBoton({ className: "boton-barrido max-sm:px-3" })}>
            <span className="hidden sm:inline">{textos.acceder}</span>
            <span className="sm:hidden">{textos.accederCorto}</span>
          </Link>
        </div>
      </div>
    </header>
    </>
  );
}

/** Botón de icono de la barra (comida, transporte): 36 px, en círculo como el resto de botones. */
const ICONO =
  "flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:outline-none";
const ICONO_SOLIDO = "border-linea-fuerte bg-surface text-tinta hover:bg-surface-2 focus-visible:ring-ring";
const ICONO_CRISTAL = "border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 focus-visible:ring-white";
