"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { AvatarPersona } from "@/components/app/avatar-persona";
import { Hand, Heart, Laugh, MicOff, PartyPopper, Pin, PinOff, ThumbsUp, WifiOff, type LucideIcon } from "@/components/ui/icon";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import type { ReaccionSala } from "@/lib/reuniones";
import { cn } from "@/lib/utils";

import type { Persona } from "./use-sala";

export const ICONO_REACCION: Record<ReaccionSala, LucideIcon> = { me_gusta: ThumbsUp, corazon: Heart, celebrar: PartyPopper, risa: Laugh };

/** Las voces, aparte de los recuadros: quien está en otra página de la cuadrícula se tiene que seguir oyendo. */
export function Voces({ personas }: { personas: Persona[] }) {
  return personas.filter((p) => !p.yo && p.voz).map((p) => <Voz key={p.clave} flujo={p.voz!} />);
}

function Voz({ flujo }: { flujo: MediaStream }) {
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!audio.current) return;
    if (audio.current.srcObject !== flujo) audio.current.srcObject = flujo;
    void audio.current.play().catch(() => undefined);
  }, [flujo]);

  return <audio ref={audio} autoPlay />;
}

/** Un recuadro de la llamada: el video, o las iniciales si la cámara está apagada, con el estado de la persona. */
export function Mosaico({
  persona: p,
  reaccion,
  fijada = false,
  alFijar,
  className,
}: {
  persona: Persona;
  reaccion?: ReaccionSala;
  fijada?: boolean;
  /** Sin él no hay botón de fijar: la ventana flotante enseña a una sola persona. */
  alFijar?: () => void;
  className?: string;
}) {
  const t = useTranslations("salaNativa");
  const video = useRef<HTMLVideoElement>(null);
  const hayVideo = Boolean(p.stream) && (p.cam || p.pantalla);
  const Reaccion = reaccion ? ICONO_REACCION[reaccion] : null;
  const aviso = p.yo ? null : p.estado === "failed" ? t("sinConexion") : p.estado === "disconnected" ? t("reconectandoPersona") : p.estado !== "connected" ? t("conectando") : null;

  useEffect(() => {
    if (video.current && video.current.srcObject !== p.stream) video.current.srcObject = p.stream;
  }, [p.stream]);

  return (
    <div
      data-habla={p.habla || undefined}
      className={cn("group/mosaico relative min-h-0 overflow-hidden rounded-card bg-card", className)}
    >
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        className={cn("absolute inset-0 size-full", p.pantalla ? "object-contain" : "object-cover", p.yo && !p.pantalla && "-scale-x-100", !hayVideo && "invisible")}
      />
      {!hayVideo && (
        <div className={cn("absolute inset-0 flex items-center justify-center", clasesDeClave(p.nombre).suave)}>
          <AvatarPersona nombre={p.nombre} url={null} tamano="lg" className={cn("scale-150", alFijar && "md:scale-[2]")} />
        </div>
      )}
      {/* El borde va encima del video: por debajo no se vería. */}
      <span aria-hidden className={cn("pointer-events-none absolute inset-0 rounded-card border-[3px] transition-colors duration-150", p.habla ? "border-marca-300" : "border-transparent")} />

      <span className="text-meta absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full bg-background/75 px-2.5 py-1 font-medium text-tinta">
        {!p.mic && <MicOff className="size-4 shrink-0" aria-label={t("microApagado")} />}
        <span className="truncate">{p.pantalla ? t("pantallaDe", { nombre: p.yo ? t("tu") : p.nombre }) : p.yo ? t("tu") : p.nombre}</span>
      </span>

      <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
        {p.mano && (
          <span className="text-meta flex items-center gap-1 rounded-full bg-mango-500 px-2.5 py-1 font-semibold text-background">
            <Hand className="size-4" />
            {t("manoArriba")}
          </span>
        )}
        {(aviso || p.debil) && (
          <span className="text-meta flex items-center gap-1 rounded-full bg-background/90 px-2.5 py-1 font-medium text-tinta">
            <WifiOff className="size-4" />
            {aviso ?? t("conexionDebil")}
          </span>
        )}
      </div>

      {Reaccion && (
        <span className="animate-entrada absolute right-3 bottom-3 flex size-12 items-center justify-center rounded-full bg-background text-marca-700 shadow-elevada">
          <Reaccion className="size-6" aria-label={t(`reacciones.${reaccion!}`)} />
        </span>
      )}

      {alFijar && <button
        type="button"
        onClick={alFijar}
        aria-pressed={fijada}
        aria-label={fijada ? t("soltarPersona", { nombre: p.nombre }) : t("fijarPersona", { nombre: p.nombre })}
        className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full bg-background/75 text-tinta transition-opacity focus-visible:opacity-100 md:opacity-0 md:group-hover/mosaico:opacity-100"
      >
        {fijada ? <PinOff className="size-4" /> : <Pin className="size-4" />}
      </button>}
    </div>
  );
}
