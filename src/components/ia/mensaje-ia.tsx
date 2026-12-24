"use client";

import { AlertCircle, ArrowUpRight, Check } from "@/components/ui/icon";
import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";

import { BotonLeer, type TextosVoz } from "@/components/ia/controles-voz";
import { TarjetaAccionIA, type TarjetaAccion } from "@/components/ia/tarjeta-accion";
import { AiOrb, type EstadoOrbe } from "@/components/ui/ai-orb";
import { cn } from "@/lib/utils";
import type { AccionSugerida, MensajeWidget } from "@/server/ia/asistente-global";
import { Button } from "@/components/ui/button";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Un paso de herramienta que el agente dio mientras respondía. */
export type PasoVisible = {
  id: string;
  herramienta: string;
  estado: "ejecutando" | "ok" | "error";
  resumen: string;
};

export type MensajeLocal = MensajeWidget & {
  fase?: "pensando" | "razonando" | "redactando";
  pasos?: PasoVisible[];
  tarjetas?: TarjetaAccion[];
};

/**
 * Burbuja de la conversación del widget.
 *
 * Lo del asistente va sin avatar fijo: el orbe que «piensa» está una sola vez,
 * en la cabecera y en la respuesta en curso. Un canvas animado por mensaje
 * pasado sería ruido y gasto de batería sin decir nada nuevo.
 */
export function MensajeIA({
  mensaje,
  alNavegar,
  voz,
}: {
  mensaje: MensajeLocal;
  alNavegar: (accion: AccionSugerida) => void;
  /** Leer la respuesta en voz alta; solo si el navegador sabe hablar. */
  voz?: { hablando: boolean; leer: () => void; textos: TextosVoz };
}) {
  const t = useTranslations("widgetIA");
  const reducido = useReducedMotion() ?? false;
  const mio = mensaje.rol === "user";

  return (
    <motion.div
      layout={!reducido}
      initial={reducido ? false : { opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      className={cn("flex", mio ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "max-w-[86%] min-w-0 rounded-card px-3.5 py-2.5",
          mio
            ? "bg-primary text-primary-foreground shadow-card"
            : "border-linea/70 bg-muted/65 text-tinta border",
        )}
      >
        {mensaje.contenido && (
          <div className="text-sm leading-relaxed break-words">
            {mio ? (
              <p className="whitespace-pre-wrap">{mensaje.contenido}</p>
            ) : (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed break-words">{children}</p>,
                  strong: ({ children }) => <strong className="font-semibold text-tinta">{children}</strong>,
                  em: ({ children }) => <em className="italic">{children}</em>,
                  ul: ({ children }) => <ul className="my-1.5 ml-4 list-disc space-y-1">{children}</ul>,
                  ol: ({ children }) => <ol className="my-1.5 ml-4 list-decimal space-y-1">{children}</ol>,
                  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                  h1: ({ children }) => <h3 className="font-semibold text-base mt-2 mb-1">{children}</h3>,
                  h2: ({ children }) => <h4 className="font-semibold text-sm mt-2 mb-1">{children}</h4>,
                  h3: ({ children }) => <h5 className="font-semibold text-xs mt-1.5 mb-1">{children}</h5>,
                  code: ({ children }) => (
                    <code className="rounded bg-black/10 dark:bg-white/10 px-1 py-0.5 font-mono text-xs">{children}</code>
                  ),
                  pre: ({ children }) => (
                    <pre className="my-2 overflow-x-auto rounded bg-black/10 dark:bg-white/10 p-2 font-mono text-xs">{children}</pre>
                  ),
                  a: ({ href, children }) => (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80 transition-opacity">
                      {children}
                    </a>
                  ),
                }}
              >
                {mensaje.contenido}
              </ReactMarkdown>
            )}
          </div>
        )}

        <PasosYTarjetas pasos={mensaje.pasos} tarjetas={mensaje.tarjetas} />

        {mensaje.accion && (
          <div className="border-linea bg-card mt-2.5 rounded-control border p-2.5 shadow-card">
            <p className="text-tinta-2 text-xs font-medium">
              {t("accionIdentificada")} · {mensaje.accion.etiqueta}
            </p>
            <Button
              type="button"
              size="md"
              onClick={() => alNavegar(mensaje.accion!)}
              className="mt-2 w-full"
            >
              {t("abrirPantalla")}
              <ArrowUpRight className="size-4" />
            </Button>
          </div>
        )}

        <div className="mt-1.5 flex items-center justify-between gap-2">
          {mensaje.hora ? (
            <p className={cn("text-xs", mio ? "text-primary-foreground" : "text-tinta-3")}>{mensaje.hora}</p>
          ) : (
            <span />
          )}
          {!mio && voz && mensaje.contenido && (
            <BotonLeer hablando={voz.hablando} alPulsar={voz.leer} textos={voz.textos} />
          )}
        </div>
      </div>
    </motion.div>
  );
}

/** Lo que hizo el agente (pasos) y lo que propone (tarjetas de aprobación). */
export function PasosYTarjetas({
  pasos,
  tarjetas,
}: {
  pasos?: PasoVisible[];
  tarjetas?: TarjetaAccion[];
}) {
  return (
    <>
      {pasos && pasos.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {pasos.map((paso) => (
            <motion.li
              key={paso.id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-tinta-2 flex items-center gap-2 text-xs"
            >
              {paso.estado === "ejecutando" ? (
                <AiOrb estado="tool-call" tamano="sm" continuo />
              ) : paso.estado === "ok" ? (
                <Check className="text-marca-600 size-4 shrink-0" />
              ) : (
                <AlertCircle className="size-4 shrink-0" />
              )}
              <span className="truncate">{paso.resumen}</span>
            </motion.li>
          ))}
        </ul>
      )}

      {tarjetas?.map((tarjeta) => (
        <TarjetaAccionIA key={tarjeta.accionId} {...tarjeta} />
      ))}
    </>
  );
}

/** Estado del orbe para la respuesta que está llegando. */
export function estadoEnVivo(enVivo: MensajeLocal | null): EstadoOrbe {
  if (!enVivo) return "thinking";
  if (enVivo.pasos?.some((paso) => paso.estado === "ejecutando")) return "tool-call";
  if (enVivo.tarjetas && enVivo.tarjetas.length > 0) return "waiting-approval";
  if (enVivo.contenido) return "streaming";
  if (enVivo.pasos && enVivo.pasos.length > 0) return "tool-result";
  if (enVivo.fase === "razonando") return "reasoning";
  return "thinking";
}
