"use client";

import { useEffect, useRef, useState } from "react";

import { useHeroPausado, useMovimientoPermitido } from "@/components/landing/hero-movimiento";
import { variantesBoton } from "@/components/ui/button-variantes";
import { ChevronLeft, ChevronRight } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import type { AnuncioPortada } from "@/lib/landing";
import { cn } from "@/lib/utils";

const SEGUNDOS_POR_DIAPOSITIVA = 7;

/** Llegan del servidor: la portada no carga el espacio `landing` en el navegador. */
export type TextosCarrusel = { region: string; anterior: string; siguiente: string; ir: string[] };

/**
 * Los anuncios del hero, por encima del fondo. La primera diapositiva es la portada de siempre (`children`).
 *
 * Es una pista con desplazamiento horizontal nativo: en el teléfono se pasa con el dedo, y además avanza sola y tiene
 * flechas y puntos. El avance se detiene con el botón de pausa, al señalar o al enfocar algo de dentro.
 */
export function HeroCarrusel({ anuncios, textos, children }: { anuncios: AnuncioPortada[]; textos: TextosCarrusel; children: React.ReactNode }) {
  const pista = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  const [atendido, setAtendido] = useState(false);
  const permitido = useMovimientoPermitido();
  const pausado = useHeroPausado();
  const total = anuncios.length + 1;

  const ir = (destino: number) => {
    const el = pista.current;
    if (!el) return;
    const i = (destino + total) % total;

    // Entre vecinas se desliza; de la última a la primera salta, para no pasar por todas las del medio.
    el.scrollTo({ left: i * el.clientWidth, behavior: permitido && Math.abs(i - indice) === 1 ? "smooth" : "instant" });
  };

  const avanzar = permitido && !pausado && !atendido;

  useEffect(() => {
    if (!avanzar) return;
    const id = setInterval(() => {
      const el = pista.current;
      // Fuera de la vista no se mueve nada: quien baja a leer no tiene por qué perder la diapositiva.
      if (!el || document.hidden || el.getBoundingClientRect().bottom < 0) return;
      const siguiente = (indice + 1) % total;

      el.scrollTo({ left: siguiente * el.clientWidth, behavior: siguiente ? "smooth" : "instant" });
    }, SEGUNDOS_POR_DIAPOSITIVA * 1000);

    return () => clearInterval(id);
  }, [avanzar, indice, total]);

  // Al girar el teléfono cambia el ancho y la pista se quedaría entre dos diapositivas.
  useEffect(() => {
    const el = pista.current;
    if (!el) return;
    const observador = new ResizeObserver(() => el.scrollTo({ left: Math.round(el.scrollLeft / el.clientWidth) * el.clientWidth, behavior: "instant" }));

    observador.observe(el);

    return () => observador.disconnect();
  }, []);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={textos.region}
      className="flex flex-1 flex-col"
      onPointerEnter={(e) => e.pointerType === "mouse" && setAtendido(true)}
      onPointerLeave={() => setAtendido(false)}
      onFocusCapture={(e) => e.target.matches(":focus-visible") && setAtendido(true)}
      onBlurCapture={() => setAtendido(false)}
    >
      {anuncios.map((a, i) => {
        // Se cargan el actual y sus vecinos: ni una portada de diez videos de golpe, ni un hueco al pasar.
        const distancia = Math.abs(i + 1 - indice);
        const cerca = permitido || indice > 0 ? Math.min(distancia, total - distancia) <= 1 : false;

        return a.medio && a.mostrarTexto && cerca ? <Medio key={a.id} medio={a.medio} visible={i + 1 === indice} jugar={i + 1 === indice && permitido && !pausado} fondo /> : null;
      })}

      <div
        ref={pista}
        onScroll={(e) => setIndice(Math.min(total - 1, Math.max(0, Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))))}
        className="sin-barra flex flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
      >
        <Diapositiva activa={indice === 0} etiqueta={textos.ir[0]}>
          {children}
        </Diapositiva>

        {anuncios.map((a, i) => (
          <Diapositiva key={a.id} activa={indice === i + 1} etiqueta={textos.ir[i + 1]}>
            {a.mostrarTexto || !a.medio ? (
              <div className="max-w-[820px]">
                <h2 className="text-[clamp(32px,5.2vw,64px)] leading-[1.05] font-bold tracking-[-0.03em] text-balance break-words">{a.titulo}</h2>
                {a.texto && <p className="mt-5 max-w-[620px] text-lg text-pretty whitespace-pre-line text-white/90 md:text-xl">{a.texto}</p>}
                {a.boton && a.enlace && (
                  <div className="mt-8">
                    <Enlace href={a.enlace} className={variantesBoton({ size: "lg", className: "boton-barrido" })}>
                      {a.boton}
                    </Enlace>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                {a.enlace ? (
                  <Enlace href={a.enlace} className="rounded-card focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
                    <Medio medio={a.medio} alt={a.titulo} visible jugar={indice === i + 1 && permitido && !pausado} />
                  </Enlace>
                ) : (
                  <Medio medio={a.medio} alt={a.titulo} visible jugar={indice === i + 1 && permitido && !pausado} />
                )}
                {a.boton && a.enlace && (
                  <Enlace href={a.enlace} className={variantesBoton({ size: "lg", className: "boton-barrido" })}>
                    {a.boton}
                  </Enlace>
                )}
              </div>
            )}
          </Diapositiva>
        ))}
      </div>

      <div className="flex items-center justify-center gap-1 pb-4 md:pb-6">
        <Flecha etiqueta={textos.anterior} onClick={() => ir(indice - 1)}>
          <ChevronLeft aria-hidden className="size-5" />
        </Flecha>
        {textos.ir.map((etiqueta, i) => (
          <button
            key={i}
            type="button"
            aria-label={etiqueta}
            aria-current={i === indice ? "true" : undefined}
            onClick={() => ir(i)}
            className="group/punto flex h-11 min-w-6 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <span className={cn("h-2 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none", i === indice ? "w-6 bg-white" : "w-2 bg-white/50 group-hover/punto:bg-white/80")} />
          </button>
        ))}
        <Flecha etiqueta={textos.siguiente} onClick={() => ir(indice + 1)}>
          <ChevronRight aria-hidden className="size-5" />
        </Flecha>
      </div>
    </div>
  );
}

/** Lo que no se ve no se enfoca ni lo lee un lector de pantalla. */
function Diapositiva({ activa, etiqueta, children }: { activa: boolean; etiqueta: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-roledescription="slide" aria-label={etiqueta} inert={!activa} className="flex w-full shrink-0 snap-start snap-always flex-col justify-center py-8 md:py-12">
      {children}
    </div>
  );
}

function Flecha({ etiqueta, onClick, children }: { etiqueta: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      onClick={onClick}
      className="flex size-11 cursor-pointer items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
    >
      {children}
    </button>
  );
}

function Enlace({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return href.startsWith("/") ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

/** De fondo llena el hero bajo el velo; si no, se enseña entero. Si no carga, desaparece y queda el fondo de siempre. */
function Medio({ medio, alt = "", visible, jugar, fondo = false }: { medio: NonNullable<AnuncioPortada["medio"]>; alt?: string; visible: boolean; jugar: boolean; fondo?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [roto, setRoto] = useState(false);

  useEffect(() => {
    if (jugar) void video.current?.play().catch(() => {});
    else video.current?.pause();
  }, [jugar]);

  if (roto) return fondo ? null : <p className="text-2xl font-bold">{alt}</p>;

  const clase = fondo
    ? cn("absolute inset-0 -z-20 size-full object-cover transition-opacity duration-500 motion-reduce:transition-none", visible ? "opacity-100" : "opacity-0")
    : "mx-auto max-h-[52svh] w-auto max-w-full rounded-card object-contain";

  return medio.tipo === "video" ? (
    <video ref={video} src={medio.url} muted loop playsInline preload="metadata" aria-hidden={fondo || undefined} aria-label={fondo ? undefined : alt} onError={() => setRoto(true)} className={clase} />
  ) : (
    // Ya viene reducida desde el panel, y así no pasa por el optimizador de imágenes.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={medio.url} alt={alt} decoding="async" onError={() => setRoto(true)} className={clase} />
  );
}
