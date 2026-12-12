"use client";

import { AudioLines, Mic, PhoneOff, Square } from "@/components/ui/icon";
import { AiOrb, type EstadoOrbe } from "@/components/ui/ai-orb";
import { cn } from "@/lib/utils";

/**
 * Conversación por voz con Elly (dic 2026, rediseño). Ocupa el cuerpo del widget: el orbe grande dice en qué está
 * (escuchando, pensando, hablando), debajo van como subtítulos lo que se le entendió a la persona y lo que Elly
 * contesta, y abajo solo dos botones: hablar/interrumpir y terminar. El ciclo (enviar al callar, volver a escuchar
 * cuando Elly termina) lo lleva el widget; esta vista solo pinta. El estado se anuncia en vivo para lectores de
 * pantalla, y todo lo dicho queda escrito en el chat al terminar.
 */

export type FaseConversacion = "escuchando" | "pensando" | "hablando" | "espera";

export type TextosConversacion = Record<FaseConversacion, string> & {
  conversar: string;
  terminar: string;
  hablar: string;
  interrumpir: string;
  /** El micrófono mientras escucha: «ya terminé, envíalo». */
  listo: string;
  tu: string;
  elly: string;
};

const ORBE: Record<FaseConversacion, EstadoOrbe> = {
  escuchando: "listening",
  pensando: "thinking",
  hablando: "streaming",
  espera: "idle",
};

/** Botón de la barra del chat que abre la conversación por voz. */
export function BotonConversar({ alPulsar, textos }: { alPulsar: () => void; textos: TextosConversacion }) {
  return (
    <button
      type="button"
      onClick={alPulsar}
      title={textos.conversar}
      className="focus-visible:ring-ring text-tinta-2 hover:bg-muted hover:text-tinta text-label flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 font-semibold outline-none transition-colors focus-visible:ring-2 [@media(pointer:coarse)]:h-11"
    >
      <AudioLines className="size-4" />
      <span>{textos.conversar}</span>
    </button>
  );
}

export function VistaConversacion({
  fase,
  oido,
  respuesta,
  aviso,
  alMicrofono,
  alTerminar,
  textos,
}: {
  fase: FaseConversacion;
  /** Lo que se va entendiendo (o se entendió) de la persona. */
  oido: string;
  /** Lo que Elly contesta, mientras llega o ya completo. */
  respuesta: string;
  /** Por qué no se escucha: permiso del micrófono, silencio, error del agente. */
  aviso?: string | null;
  alMicrofono: () => void;
  alTerminar: () => void;
  textos: TextosConversacion;
}) {
  const microActivo = fase === "escuchando" || fase === "hablando";
  const etiquetaMicro = fase === "hablando" ? textos.interrumpir : fase === "escuchando" ? textos.listo : textos.hablar;

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center px-6 pt-8 pb-6">
      <div className="flex flex-col items-center gap-4 text-center">
        {/* La librería del orbe dibuja como mucho a 64 px: se agranda al doble, que es lo único que hay que mirar. */}
        <span className="flex size-32 items-center justify-center">
          <AiOrb estado={ORBE[fase]} tamano="lg" continuo className="scale-200" />
        </span>
        <p aria-live="polite" className="text-section text-tinta font-semibold">
          {textos[fase]}
        </p>
      </div>

      <div className="mt-6 min-h-0 w-full flex-1 space-y-4 overflow-y-auto">
        {oido && (
          <div>
            <p className="text-meta font-semibold">{textos.tu}</p>
            <p className={cn("text-body text-tinta mt-0.5", fase === "escuchando" && "text-tinta-2")}>{oido}</p>
          </div>
        )}
        {respuesta && fase !== "escuchando" && (
          <div>
            <p className="text-meta font-semibold">{textos.elly}</p>
            <p className="text-body text-tinta-2 mt-0.5 line-clamp-6 whitespace-pre-line">{respuesta}</p>
          </div>
        )}
        {aviso && fase === "espera" && <p className="text-meta text-center">{aviso}</p>}
      </div>

      <div className="mt-4 flex items-end justify-center gap-8">
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={alTerminar}
            aria-label={textos.terminar}
            className="focus-visible:ring-ring bg-muted text-tinta hover:bg-linea flex size-12 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2"
          >
            <PhoneOff className="size-5" />
          </button>
          <span className="text-meta" aria-hidden>
            {textos.terminar}
          </span>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={alMicrofono}
            disabled={fase === "pensando"}
            aria-label={etiquetaMicro}
            className={cn(
              "focus-visible:ring-ring flex size-16 items-center justify-center rounded-full shadow-card outline-none transition-colors focus-visible:ring-2 disabled:opacity-40",
              microActivo ? "bg-marca-50 text-marca-700" : "bg-marca-500 text-white hover:bg-marca-600",
            )}
          >
            {microActivo ? <Square className="size-5 fill-current" /> : <Mic className="size-6" />}
          </button>
          <span className="text-meta" aria-hidden>
            {etiquetaMicro}
          </span>
        </div>
      </div>
    </div>
  );
}
