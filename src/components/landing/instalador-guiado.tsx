"use client";

import { useState, useSyncExternalStore } from "react";

import { IconoApple, IconoWindows } from "@/components/landing/iconos-sistemas";
import { VentanaMac, VentanaWindows, type TextosVentana } from "@/components/landing/instalador-ventanas";
import { TITULO_SECCION } from "@/components/landing/piezas";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Check, ChevronLeft, ChevronRight, Download } from "@/components/ui/icon";
import { DESCARGAS } from "@/lib/descargas";
import { cn } from "@/lib/utils";

type Sistema = "windows" | "mac";

export type TextosInstalador = {
  titulo: string;
  lema: string;
  telefono: string;
  elegir: string;
  descargar: string;
  chipM: string;
  intel: string;
  cual: string;
  anterior: string;
  siguiente: string;
  paso: string[];
  windows: string[];
  mac: string[];
  v: TextosVentana;
};

const SISTEMAS = [
  { id: "windows", nombre: "Windows", Logo: IconoWindows },
  { id: "mac", nombre: "Mac", Logo: IconoApple },
] as const;

/** El iPad se presenta como Mac, pero tiene pantalla táctil: allí no se instala y da igual lo que salga elegido. */
const detectar = (): Sistema => (/Mac OS X/.test(navigator.userAgent) && navigator.maxTouchPoints < 2 ? "mac" : "windows");
const sinCambios = () => () => {};

/**
 * Descarga y ensayo de la instalación. En vez de explicar los avisos de Windows y macOS con párrafos, se enseñan: cada paso
 * es la ventana que la persona va a ver, y se avanza pulsando el mismo botón que tendrá que pulsar en ella.
 */
export function InstaladorGuiado({ textos }: { textos: TextosInstalador }) {
  const detectado = useSyncExternalStore<Sistema>(sinCambios, detectar, () => "windows");
  const [elegido, setElegido] = useState<Sistema | null>(null);
  const [paso, setPaso] = useState(0);
  const sistema = elegido ?? detectado;
  const pasos = textos[sistema];
  const ultimo = paso === pasos.length - 1;
  const seguir = () => setPaso((p) => Math.min(p + 1, pasos.length - 1));
  const Ventana = sistema === "windows" ? VentanaWindows : VentanaMac;

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div className="rv">
        <h2 id="descargar-titulo" className={cn(TITULO_SECCION, "text-white")}>
          {textos.titulo}
        </h2>
        <p className="mt-4 text-white/75 max-md:hidden">{textos.lema}</p>
        <p className="mt-4 text-white/75 md:hidden">{textos.telefono}</p>

        <div role="group" aria-label={textos.elegir} className="mt-8 grid max-w-sm grid-cols-2 gap-3">
          {SISTEMAS.map(({ id, nombre, Logo }) => (
            <button
              key={id}
              type="button"
              aria-pressed={sistema === id}
              onClick={() => {
                setElegido(id);
                setPaso(0);
              }}
              className={cn(
                "flex flex-col items-center gap-3 rounded-card border-2 py-5 font-semibold transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
                sistema === id ? "border-brand-300 bg-white/10 text-white" : "border-white/15 text-white/65 hover:border-white/40 hover:text-white",
              )}
            >
              <Logo className="size-9" />
              {nombre}
            </button>
          ))}
        </div>

        <div className="mt-6 flex min-h-[88px] max-w-sm flex-col gap-3">
          {sistema === "windows" ? (
            <Boton href={DESCARGAS.windows} ancho>
              {textos.descargar}
            </Boton>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Boton href={DESCARGAS.macChipM}>{textos.chipM}</Boton>
                <Boton href={DESCARGAS.macIntel}>{textos.intel}</Boton>
              </div>
              <p className="text-center text-sm text-white/65">{textos.cual}</p>
            </>
          )}
        </div>
      </div>

      <div className="rv overflow-hidden rounded-hoja border border-white/15 bg-white/[0.06]">
        <ol className="flex gap-2 px-5 pt-5 md:px-7 md:pt-7">
          {pasos.map((nombre, i) => (
            <li key={nombre} className="flex-1">
              <button
                type="button"
                aria-label={`${textos.paso[i]}: ${nombre}`}
                aria-current={i === paso ? "step" : undefined}
                onClick={() => setPaso(i)}
                className="group/paso flex h-6 w-full items-center rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <span className={cn("h-1.5 w-full rounded-full transition-colors duration-300", i <= paso ? "bg-brand-300" : "bg-white/20 group-hover/paso:bg-white/40")} />
              </button>
            </li>
          ))}
        </ol>

        {/* Alto fijo: al pasar de una ventana a otra nada se mueve. */}
        <div className="flex h-[320px] items-center justify-center px-5 md:h-[360px] md:px-10">
          <div key={`${sistema}-${paso}`} className="vista-entra flex w-full justify-center">
            <Ventana paso={paso} t={textos.v} alPulsar={seguir} />
          </div>
        </div>

        <div className="flex min-h-[84px] items-center gap-4 border-t border-white/15 px-5 py-4 md:px-7">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-300 font-bold text-brand-950">
            {ultimo ? <Check aria-hidden className="size-[18px]" /> : paso + 1}
          </span>
          <p aria-live="polite" className="min-w-0 flex-1 font-semibold text-white">
            {pasos[paso]}
          </p>
          <Flecha etiqueta={textos.anterior} apagada={paso === 0} alPulsar={() => setPaso(paso - 1)}>
            <ChevronLeft aria-hidden className="size-5" />
          </Flecha>
          <Flecha etiqueta={textos.siguiente} apagada={ultimo} alPulsar={seguir}>
            <ChevronRight aria-hidden className="size-5" />
          </Flecha>
        </div>
      </div>
    </div>
  );
}

function Boton({ href, ancho, children }: { href: string; ancho?: boolean; children: React.ReactNode }) {
  return (
    <a href={href} className={variantesBoton({ size: "lg", className: cn("boton-barrido boton-barrido-claro", ancho && "w-full") })}>
      <Download aria-hidden />
      {children}
    </a>
  );
}

function Flecha({ etiqueta, apagada, alPulsar, children }: { etiqueta: string; apagada: boolean; alPulsar: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      disabled={apagada}
      onClick={alPulsar}
      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}
