"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Circle, Maximize2, Mic, MicOff, MonitorUp, PhoneOff, PictureInPicture2, Sparkles, Video, VideoOff, type LucideIcon } from "@/components/ui/icon";
import type { ReaccionSala } from "@/lib/reuniones";
import { cn } from "@/lib/utils";

import { Mosaico } from "./mosaico";
import type { Persona, Sala } from "./use-sala";

/**
 * La reunión en pequeño: sigue a la persona por el portal y, sacada a su propia ventana, por encima de cualquier
 * programa. Los botones son `Button` sueltos y no menús: en la ventana de fuera un menú se abriría en la página.
 */
export function MiniSala({ sala, persona, reaccion, titulo, sinLeer, graban, notas, aviso, volver, sacar, colgar, fuera = false, children }: {
  sala: Sala;
  persona: Persona;
  reaccion?: ReaccionSala;
  titulo: string;
  sinLeer: number;
  graban: boolean;
  notas: boolean;
  aviso: string | null;
  volver: () => void;
  /** Llevarla fuera del portal; sin él, el navegador no puede o ya está fuera. */
  sacar?: () => void;
  colgar: () => void;
  fuera?: boolean;
  children?: React.ReactNode;
}) {
  const t = useTranslations("salaNativa");
  const { mio } = sala;
  const boton = (Icono: LucideIcon, texto: string, hacer: () => unknown, opciones: { variante?: "default" | "outline" | "danger-solid"; className?: string } = {}) => (
    <Button type="button" size="icon-lg" variant={opciones.variante ?? "outline"} aria-label={texto} title={texto} onClick={hacer} className={opciones.className}>
      <Icono />
    </Button>
  );

  return (
    <section aria-label={t("mini.titulo", { titulo })} className={cn("escenario-llamada dark flex flex-col gap-2 bg-background p-2 text-foreground", fuera ? "h-dvh" : "rounded-hoja border border-linea shadow-overlay")}>
      <div className="flex items-center gap-2 px-1">
        <p className="text-label min-w-0 flex-1 truncate font-semibold text-tinta">{titulo}</p>
        {graban && <Circle className="size-4 shrink-0 fill-current text-tinta" aria-label={t("grabar.aviso")} />}
        {notas && <Sparkles className="size-4 shrink-0 text-marca-700" aria-label={t("notas.aviso")} />}
        <span className="text-meta shrink-0 text-tinta-2">{t("mini.dentro", { n: sala.personas.length })}</span>
      </div>
      <Mosaico persona={persona} reaccion={reaccion} className={fuera ? "flex-1" : "aspect-video"} />
      {(aviso || sala.reconectando) && (
        <p role="status" className="text-meta px-1 text-tinta">
          {sala.reconectando ? t("reconectando") : aviso}
        </p>
      )}
      {children}
      <div role="toolbar" aria-label={t("controles")} className="flex justify-between gap-1">
        {boton(mio.mic ? Mic : MicOff, mio.mic ? t("silenciar") : t("activarMicro"), sala.alternarMicrofono, { variante: mio.mic ? "outline" : "default" })}
        {boton(mio.cam ? Video : VideoOff, mio.cam ? t("apagarCamara") : t("encenderCamara"), sala.alternarCamara, { variante: mio.cam ? "outline" : "default" })}
        {boton(MonitorUp, mio.pantalla ? t("dejarDeCompartir") : t("compartir"), sala.alternarPantalla, { variante: mio.pantalla ? "default" : "outline", className: "max-md:hidden" })}
        <span className="relative">
          {boton(Maximize2, sinLeer > 0 ? `${t("mini.volver")}. ${t("chatSinLeer", { n: sinLeer })}` : t("mini.volver"), volver)}
          {sinLeer > 0 && <span aria-hidden className="text-meta pointer-events-none absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-tinta px-1 font-semibold text-background">{sinLeer}</span>}
        </span>
        {sacar && boton(PictureInPicture2, t("mini.sacar"), sacar)}
        {boton(PhoneOff, t("salirReunion"), colgar, { variante: "danger-solid" })}
      </div>
    </section>
  );
}

const MARGEN = 8;

/** Dónde la dejó la persona: al volver a salir de la sala aparece en el mismo sitio. */
let ultimoSitio: { x: number; y: number } | null = null;

/**
 * El marco que la mantiene sobre el portal y deja moverla. Los eventos van directos al nodo y no por React: así un clic
 * aquí no llega a `document`, que es donde un formulario abierto escucha para cerrarse al pulsar fuera.
 */
export function MarcoFlotante({ children }: { children: React.ReactNode }) {
  const marco = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = marco.current!;
    let agarre: { x: number; y: number } | null = null;
    const poner = (x: number, y: number) => {
      ultimoSitio = {
        x: Math.max(MARGEN, Math.min(x, window.innerWidth - el.offsetWidth - MARGEN)),
        y: Math.max(MARGEN, Math.min(y, window.innerHeight - el.offsetHeight - MARGEN)),
      };
      Object.assign(el.style, { left: `${ultimoSitio.x}px`, top: `${ultimoSitio.y}px`, right: "auto", bottom: "auto" });
    };
    const acomodar = () => ultimoSitio && poner(ultimoSitio.x, ultimoSitio.y);
    const alBajar = (e: PointerEvent) => {
      e.stopPropagation();
      if (e.button !== 0 || (e.target as Element).closest("button, a")) return;
      const caja = el.getBoundingClientRect();

      agarre = { x: e.clientX - caja.left, y: e.clientY - caja.top };
      el.setPointerCapture(e.pointerId);
    };
    const alMover = (e: PointerEvent) => agarre && poner(e.clientX - agarre.x, e.clientY - agarre.y);
    const alSoltar = () => {
      agarre = null;
    };

    acomodar();
    el.addEventListener("pointerdown", alBajar);
    el.addEventListener("pointermove", alMover);
    el.addEventListener("pointerup", alSoltar);
    el.addEventListener("pointercancel", alSoltar);
    window.addEventListener("resize", acomodar);

    return () => {
      el.removeEventListener("pointerdown", alBajar);
      el.removeEventListener("pointermove", alMover);
      el.removeEventListener("pointerup", alSoltar);
      el.removeEventListener("pointercancel", alSoltar);
      window.removeEventListener("resize", acomodar);
    };
  }, []);

  return (
    // En escritorio queda sobre los formularios (que apagan los clics de `body`): silenciarse no puede esperar a guardar.
    // En el teléfono va debajo, porque taparía sus botones. `aria-live="off"`: Radix esconde al lector de pantalla todo
    // lo que está fuera de un diálogo abierto, menos lo que lleva `aria-live`; y la llamada sigue.
    <div
      ref={marco}
      aria-live="off"
      className="animate-entrada pointer-events-auto fixed right-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[45] w-64 cursor-grab touch-none select-none active:cursor-grabbing md:right-6 md:bottom-24 md:z-[55] md:w-80 print:hidden"
    >
      {children}
    </div>
  );
}
