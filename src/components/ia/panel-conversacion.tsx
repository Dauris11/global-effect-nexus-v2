"use client";

import { AudioLines, Mic, PhoneOff, Square } from "@/components/ui/icon";
import { AiOrb, type EstadoOrbe } from "@/components/ui/ai-orb";
import { cn } from "@/lib/utils";

/**
 * Modo conversación de Elly: el orbe dice en qué está (escuchando, pensando,
 * hablando) y debajo van los dos únicos controles que hacen falta con las manos
 * libres: hablar/cortar y terminar. El estado se anuncia en vivo para lectores
 * de pantalla; las barras de voz solo se mueven si la persona no pidió menos
 * movimiento (`motion-safe`).
 */

export type FaseConversacion = "escuchando" | "pensando" | "hablando" | "espera";

export type TextosConversacion = {
  conversar: string;
  terminar: string;
  escuchando: string;
  pensando: string;
  hablando: string;
  espera: string;
  hablar: string;
  cortar: string;
};

/** Botón de la barra del widget que abre (o cierra) la conversación por voz. */
export function BotonConversar({
  activo,
  alPulsar,
  textos,
}: {
  activo: boolean;
  alPulsar: () => void;
  textos: TextosConversacion;
}) {
  const etiqueta = activo ? textos.terminar : textos.conversar;

  return (
    <button
      type="button"
      onClick={alPulsar}
      aria-pressed={activo}
      aria-label={etiqueta}
      title={etiqueta}
      className={cn(
        "focus-visible:ring-ring flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-label font-semibold outline-none transition-colors focus-visible:ring-2 [@media(pointer:coarse)]:h-11",
        activo ? "bg-marca-500 text-white hover:bg-marca-600" : "text-tinta-2 hover:bg-muted hover:text-tinta",
      )}
    >
      <AudioLines className="size-4" />
      <span>{textos.conversar}</span>
    </button>
  );
}

const ORBE: Record<FaseConversacion, EstadoOrbe> = {
  escuchando: "listening",
  pensando: "thinking",
  hablando: "streaming",
  espera: "idle",
};

export function PanelConversacion({
  fase,
  estadoPensando,
  transcripcion,
  aviso,
  alHablar,
  alTerminar,
  textos,
}: {
  fase: FaseConversacion;
  /** Lo que el agente hace mientras piensa (herramienta, aprobación…), para el orbe. */
  estadoPensando?: EstadoOrbe;
  /** Lo que se va entendiendo mientras la persona habla, en vivo. */
  transcripcion?: string;
  /** Por qué no se escucha (permiso del micrófono, silencio). */
  aviso?: string;
  alHablar: () => void;
  alTerminar: () => void;
  textos: TextosConversacion;
}) {
  const estado = fase === "pensando" && estadoPensando ? estadoPensando : ORBE[fase];
  const activoMic = fase === "escuchando" || fase === "hablando";

  return (
    <div className="border-linea bg-card mb-2 flex items-center gap-3 rounded-card border px-3 py-2.5 shadow-card">
      <AiOrb estado={estado} tamano="lg" continuo className="shrink-0" />

      <div className="min-w-0 flex-1">
        <p aria-live="polite" className="text-tinta text-body font-semibold">
          {textos[fase]}
        </p>
        {transcripcion ? (
          <p className="text-tinta-2 text-label mt-0.5 line-clamp-2 italic">{transcripcion}</p>
        ) : aviso && fase === "espera" ? (
          <p className="text-tinta-2 text-label mt-0.5">{aviso}</p>
        ) : null}
        <span aria-hidden className="mt-1.5 flex h-3 items-end gap-0.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={cn(
                "w-1 rounded-full transition-all duration-300",
                fase === "hablando" || fase === "escuchando" ? "bg-marca-500 motion-safe:animate-pulse" : "bg-linea-fuerte",
                fase === "hablando" || fase === "escuchando" ? ["h-2", "h-3", "h-1.5", "h-3", "h-2"][i] : "h-1",
              )}
              style={{ animationDelay: `${i * 140}ms` }}
            />
          ))}
        </span>
      </div>

      <button
        type="button"
        onClick={alHablar}
        disabled={fase === "pensando"}
        aria-label={activoMic ? textos.cortar : textos.hablar}
        title={activoMic ? textos.cortar : textos.hablar}
        className={cn(
          "focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 disabled:opacity-40",
          activoMic ? "bg-marca-50 text-marca-700" : "bg-marca-500 text-white hover:bg-marca-600",
        )}
      >
        {activoMic ? <Square className="size-4 fill-current" /> : <Mic className="size-5" />}
      </button>
      <button
        type="button"
        onClick={alTerminar}
        aria-label={textos.terminar}
        title={textos.terminar}
        className="focus-visible:ring-ring text-tinta-2 hover:bg-muted hover:text-tinta flex size-11 shrink-0 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2"
      >
        <PhoneOff className="size-5" />
      </button>
    </div>
  );
}
