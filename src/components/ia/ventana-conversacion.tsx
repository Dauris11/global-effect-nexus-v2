"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";

import { TarjetaAccionIA, type TarjetaAccion } from "@/components/ia/tarjeta-accion";
import type { FaseConversacion } from "@/components/ia/use-conversacion";
import { AudioLines, Mic, PhoneOff, Square } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Ventana de conversación por voz con Elly (dic 2026): a pantalla completa y solo para hablar. Al centro, una
 * animación grande que cambia con la fase —ondas que salen al escuchar, arcos que giran al pensar, núcleo que late
 * con barras de voz al hablar—; debajo, como subtítulos, lo que se entendió y lo que Elly contesta; abajo, dos
 * botones (hablar/interrumpir y terminar). El ciclo lo lleva `useConversacion`; esto solo pinta.
 *
 * Es un diálogo de Radix: atrapa el foco y Escape termina la conversación. Con «reducir movimiento» la animación
 * se queda quieta y la fase se lee igual en el texto (que se anuncia en vivo).
 */

/** Botón de la barra del chat que abre la ventana. */
export function BotonConversar({ alPulsar, className }: { alPulsar: () => void; className?: string }) {
  const t = useTranslations("voice.conversacion");

  return (
    <button
      type="button"
      onClick={alPulsar}
      title={t("conversar")}
      className={cn(
        "focus-visible:ring-ring text-tinta-2 hover:bg-muted hover:text-tinta text-label flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 font-semibold outline-none transition-colors focus-visible:ring-2 [@media(pointer:coarse)]:h-11",
        className,
      )}
    >
      <AudioLines className="size-4" />
      <span>{t("conversar")}</span>
    </button>
  );
}

export function VentanaConversacion({
  abierta,
  fase,
  oido,
  respuesta,
  aviso,
  tarjetas = [],
  alMicrofono,
  alTerminar,
}: {
  abierta: boolean;
  /** Acciones que Elly propone en esta respuesta: se aprueban aquí mismo, como en el chat. */
  tarjetas?: readonly TarjetaAccion[];
  fase: FaseConversacion;
  /** Lo que se va entendiendo (o se entendió) de la persona. */
  oido: string;
  /** Lo que Elly contesta, mientras llega o ya completo. */
  respuesta: string;
  /** Por qué no se escucha: permiso del micrófono, silencio, error. */
  aviso?: string | null;
  alMicrofono: () => void;
  alTerminar: () => void;
}) {
  const t = useTranslations("voice.conversacion");
  const microActivo = fase === "escuchando" || fase === "hablando";
  const etiquetaMicro = fase === "hablando" ? t("interrumpir") : fase === "escuchando" ? t("listo") : t("hablar");

  return (
    <DialogPrimitive.Root open={abierta} onOpenChange={(v) => !v && alTerminar()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="bg-background fixed inset-0 z-[80] flex flex-col items-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none"
          aria-describedby={undefined}
        >
          <div className="flex w-full max-w-2xl items-center gap-2">
            <AudioLines className="text-marca-500 size-5" />
            <DialogPrimitive.Title className="text-section text-tinta font-semibold">{t("titulo")}</DialogPrimitive.Title>
          </div>

          <div className="flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center gap-8">
            <AnimacionVoz fase={fase} />
            <p aria-live="polite" className="text-page text-tinta text-center font-semibold">
              {t(fase)}
            </p>

            <div className="max-h-[38dvh] w-full space-y-4 overflow-y-auto text-center">
              {oido && (
                <div>
                  <p className="text-meta font-semibold">{t("tu")}</p>
                  <p className={cn("text-body mt-1 text-lg", fase === "escuchando" ? "text-tinta-2" : "text-tinta")}>{oido}</p>
                </div>
              )}
              {respuesta && fase !== "escuchando" && (
                <div>
                  <p className="text-meta font-semibold">{t("elly")}</p>
                  <p className="text-body text-tinta-2 mt-1 line-clamp-6 whitespace-pre-line text-lg">{respuesta}</p>
                </div>
              )}
              {fase !== "escuchando" && tarjetas.length > 0 && (
                <div className="mx-auto max-w-md text-left">
                  {tarjetas.map((tarjeta) => (
                    <TarjetaAccionIA key={tarjeta.accionId} {...tarjeta} />
                  ))}
                </div>
              )}
              {aviso && fase === "espera" && <p className="text-meta">{aviso}</p>}
            </div>
          </div>

          <div className="flex items-end justify-center gap-12">
            <Control etiqueta={t("terminar")} alPulsar={alTerminar} className="bg-muted text-tinta hover:bg-linea size-14">
              <PhoneOff className="size-6" />
            </Control>
            <Control
              etiqueta={etiquetaMicro}
              alPulsar={alMicrofono}
              deshabilitado={fase === "pensando"}
              className={cn(
                "size-20 shadow-elevada",
                microActivo ? "bg-marca-50 text-marca-700" : "bg-primary hover:bg-(--btn-primary-hover) text-primary-foreground",
              )}
            >
              {microActivo ? <Square className="size-6 fill-current" /> : <Mic className="size-7" />}
            </Control>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Control({
  etiqueta,
  alPulsar,
  deshabilitado,
  className,
  children,
}: {
  etiqueta: string;
  alPulsar: () => void;
  deshabilitado?: boolean;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={alPulsar}
        disabled={deshabilitado}
        aria-label={etiqueta}
        className={cn(
          "focus-visible:ring-ring flex items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-40",
          className,
        )}
      >
        {children}
      </button>
      <span aria-hidden className="text-label text-tinta-2 font-medium">
        {etiqueta}
      </span>
    </div>
  );
}

/**
 * La animación grande, dibujada con capas (no con el orbe de 64 px, que agrandado se ve borroso): un núcleo de
 * marca y, alrededor, lo que dice la fase. Solo se animan `transform` y `opacity`.
 */
export function AnimacionVoz({ fase }: { fase: FaseConversacion }) {
  const reducido = useReducedMotion() ?? false;
  const quieto = reducido || fase === "espera";

  return (
    <div aria-hidden className="relative flex size-[min(64vw,18rem)] items-center justify-center">
      <AnimatePresence>
        {/* Escuchando: ondas que salen del núcleo, como el sonido que entra. */}
        {fase === "escuchando" &&
          !reducido &&
          [0, 1, 2].map((i) => (
            <motion.span
              key={`onda-${i}`}
              className="border-marca-300 absolute inset-[18%] rounded-full border-2"
              initial={{ scale: 1, opacity: 0.7 }}
              animate={{ scale: 1.9, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: "easeOut" }}
            />
          ))}

        {/* Pensando: dos arcos que giran en sentidos contrarios. */}
        {fase === "pensando" && (
          <>
            <motion.span
              key="arco-1"
              className="border-t-marca-500 border-r-marca-300 absolute inset-[6%] rounded-full border-4 border-transparent"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, rotate: reducido ? 0 : 360 }}
              exit={{ opacity: 0 }}
              transition={{ rotate: { duration: 1.6, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.3 } }}
            />
            <motion.span
              key="arco-2"
              className="border-b-marca-300 absolute inset-[12%] rounded-full border-4 border-transparent"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, rotate: reducido ? 0 : -360 }}
              exit={{ opacity: 0 }}
              transition={{ rotate: { duration: 2.4, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.3 } }}
            />
          </>
        )}

        {/* Hablando: un halo que late al ritmo de la voz. */}
        {fase === "hablando" && (
          <motion.span
            key="halo"
            className="bg-marca-300/30 absolute inset-[8%] rounded-full"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={reducido ? { opacity: 1 } : { opacity: [0.5, 1, 0.5], scale: [0.92, 1.04, 0.92] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
      </AnimatePresence>

      {/* El núcleo: respira en espera, se encoge un poco al escuchar y late al hablar. */}
      <motion.span
        className="bg-marca-500 shadow-elevada relative flex size-[46%] items-center justify-center rounded-full"
        animate={
          quieto
            ? { scale: fase === "espera" && !reducido ? [1, 1.04, 1] : 1 }
            : fase === "escuchando"
              ? { scale: [0.94, 1, 0.94] }
              : fase === "hablando"
                ? { scale: [1, 1.08, 0.98, 1.06, 1] }
                : { scale: [1, 0.96, 1] }
        }
        transition={{ duration: fase === "hablando" ? 0.9 : fase === "espera" ? 3.2 : 1.6, repeat: Infinity, ease: "easeInOut" }}
      >
        {/* Barras de voz dentro del núcleo: se mueven al hablar y al escuchar, quietas en lo demás. */}
        <span className="flex h-1/3 items-center gap-[6%]">
          {[0.5, 0.85, 1, 0.7, 0.45].map((alto, i) => (
            <motion.span
              key={i}
              className="w-[0.45rem] rounded-full bg-white"
              style={{ height: "100%", originY: 0.5 }}
              animate={
                !reducido && (fase === "hablando" || fase === "escuchando")
                  ? { scaleY: [alto * 0.4, alto, alto * 0.55, alto * 0.9, alto * 0.4] }
                  : { scaleY: 0.25 }
              }
              transition={{ duration: fase === "hablando" ? 0.8 : 1.3, repeat: Infinity, delay: i * 0.09, ease: "easeInOut" }}
            />
          ))}
        </span>
      </motion.span>
    </div>
  );
}
