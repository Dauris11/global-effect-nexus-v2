"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { PanelGuia, RevisionGuia, useGuiaEntrevista, type ResponderGuia } from "@/components/habitudes/reclutamiento/guia-entrevista";
import { useTranscripcion } from "@/components/ia/use-voz";
import { AnimacionVoz } from "@/components/ia/ventana-conversacion";
import { Button } from "@/components/ui/button";
import { AlertCircle, Info, Mic, Pause, Sparkles, X } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import type { ExpedienteLeido } from "@/lib/expediente-papel";
import { MAXIMO_TRANSCRIPCION, obligatoriasSinRespuesta, textoParaCerrar } from "@/lib/guia-entrevista";
import { cn } from "@/lib/utils";
import type { EstadoEntrevista } from "@/server/ia/entrevista-nucleo";

const SIN_FICHA: Record<string, string> = {};

/** Aparte y solo con guía: el dictado de un expediente en papel no recibe los textos de `guiaEntrevista`. */
function AvisoObligatorias({ faltan }: { faltan: readonly string[] }) {
  const t = useTranslations("guiaEntrevista");

  return (
    <div role="alert" className="text-body flex max-h-24 w-full shrink-0 items-start gap-2 overflow-y-auto rounded-control bg-marca-50 p-3 text-marca-700 lg:max-h-40">
      <Info className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-semibold">{t("faltan", { n: faltan.length })}</p>
        <ul className="text-meta mt-1 list-disc pl-4">
          {faltan.map((id) => (
            <li key={id}>{t(`preguntas.${id}`)}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function TerminarSinEllas() {
  return useTranslations("guiaEntrevista")("terminarSinEllas");
}

/**
 * Entrevista de ingreso con Elly (dic 2026): Elly escucha la entrevista a un estudiante nuevo, la transcribe en vivo
 * y, al terminar, propone los datos de la ficha. A pantalla completa, como la conversación por voz.
 *
 * Primero un aviso: hay que decirle a la persona entrevistada que Elly está escuchando y tomando nota. Mientras
 * escucha se puede pausar; al pausar, lo transcrito se puede corregir a mano. Terminar pasa SIEMPRE por esa revisión
 * (27 dic 2026: antes se la saltaba y perdía la última frase); «Confirmar y llenar la ficha» guarda
 * la transcripción en el historial y le pasa la lectura al formulario (`alLeer`), que marca los campos que llenó
 * Elly para revisarlos antes de guardar. Nada se guarda solo.
 *
 * La entrevista es solo del reclutador (reunión del 20 dic 2026): vive en la ficha de reclutamiento, que pasa
 * `cerrar` (su acción, con su puerta). Con `responder`, al lado se ve la guía de preguntas del formulario de la
 * Fundación: en verde lo preguntado, con la respuesta que Elly va oyendo; al pausar, las respuestas se corroboran
 * y van primero en lo que Elly lee al cerrar.
 */
export function EntrevistaElly({
  idioma,
  cerrar,
  alLeer,
  responder,
  ficha = SIN_FICHA,
  abrirAlInicio = false,
  dictado = false,
}: {
  idioma: "es" | "en";
  cerrar: (transcripcion: string) => Promise<EstadoEntrevista>;
  alLeer: (leido: ExpedienteLeido, transcripcion: string) => void;
  responder?: ResponderGuia;
  /** Lo que la ficha ya trae: una pregunta obligatoria que ya está ahí no se reclama al terminar. */
  ficha?: Record<string, string>;
  abrirAlInicio?: boolean;
  /** Una persona dicta un expediente que tiene delante: no hay entrevistado a quien avisar ni se guarda lo dicho. */
  dictado?: boolean;
}) {
  const t = useTranslations("entrevistaElly");
  const td = useTranslations("entrevistaElly.dictado");
  const propio = dictado ? td : t;
  const [abierta, setAbierta] = useState(abrirAlInicio);
  const [empezada, setEmpezada] = useState(false);
  const [pausada, setPausada] = useState(false);
  const [error, setError] = useState<EstadoEntrevista["estado"] | null>(null);
  const [cerrando, iniciarCierre] = useTransition();
  const voz = useTranscripcion(idioma);
  const guia = useGuiaEntrevista(voz.texto, voz.parcial, responder);
  // Avisa una vez y deja terminar: una familia puede no querer contestar y la entrevista no se puede quedar atrapada.
  const [avisado, setAvisado] = useState(false);
  const faltan = responder ? obligatoriasSinRespuesta(guia.respuestas, guia.hecha, ficha) : [];

  const pausar = () => {
    setPausada(true);
    voz.pausar();
    guia.forzar();
  };

  const empezar = () => {
    setPausada(false);
    setEmpezada(true);
    setError(null);
    voz.iniciar();
  };

  const seguir = () => {
    setPausada(false);
    setAvisado(false);
    guia.seguir();
    voz.iniciar();
  };

  const salir = () => {
    voz.pausar();
    setAbierta(false);
  };

  const terminar = () => {
    const texto = voz.texto.trim();

    if (!texto) return setError("vacia");
    if (faltan.length > 0 && !avisado) return setAvisado(true);
    const enviado = responder ? textoParaCerrar(guia.paraCerrar(), texto, MAXIMO_TRANSCRIPCION) : texto;

    iniciarCierre(async () => {
      const r = await cerrar(enviado).catch((): EstadoEntrevista => ({ estado: "error" }));

      if (r.estado !== "ok") return setError(r.estado);
      alLeer(r.leido, enviado);
      voz.setTexto("");
      setEmpezada(false);
      setAbierta(false);
    });
  };

  // Mientras se abre el micrófono tampoco se escucha, y eso no es estar revisando.
  const revisando = !voz.escuchando && !cerrando && (pausada || Boolean(voz.error));
  const fase = cerrando ? "pensando" : voz.escuchando ? "escuchando" : "espera";

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAbierta(true)} disabled={!voz.soporta} title={voz.soporta ? undefined : t("sinSoporte")}>
        <Mic className="size-4" />
        {propio("abrir")}
      </Button>

      <DialogPrimitive.Root open={abierta} onOpenChange={(v) => (v ? setAbierta(true) : salir())}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="bg-background fixed inset-0 z-[80] flex flex-col items-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none"
          >
            <div className="flex w-full max-w-3xl items-center gap-2">
              <Sparkles className="text-marca-500 size-5" />
              <DialogPrimitive.Title className="text-section text-tinta flex-1 font-semibold">{propio("titulo")}</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="ghost" size="icon" aria-label={propio("salir")}>
                  <X className="size-5" />
                </Button>
              </DialogPrimitive.Close>
            </div>

            {!empezada ? (
              <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 text-center">
                <AnimacionVoz fase="espera" />
                <p className="text-body text-tinta-2 flex items-start gap-2 rounded-card bg-marca-50 p-4 text-left text-marca-700">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  {propio("aviso")}
                </p>
                <Button type="button" size="lg" onClick={empezar}>
                  <Mic className="size-4" />
                  {t("empezar")}
                </Button>
              </div>
            ) : (
              <div className={cn("flex min-h-0 w-full flex-1 flex-col gap-4 pt-4", responder ? "max-w-6xl lg:flex-row" : "max-w-3xl")}>
                {/* En el móvil la guía va arriba: es lo que el reclutador consulta; lo transcrito es la prueba. */}
                {responder && (
                  <div
                    className={cn(
                      "order-first flex min-h-0 flex-col lg:order-last lg:max-h-none",
                      // Al revisar, las respuestas son lo principal y ocupan el sitio grande.
                      revisando ? "flex-1" : "max-h-[45dvh] lg:w-[26rem] lg:shrink-0",
                    )}
                  >
                    {!revisando ? (
                      <PanelGuia guia={guia} escuchando={voz.escuchando} />
                    ) : (
                      <div className="min-h-0 flex-1 overflow-y-auto rounded-card border border-linea bg-card p-4">
                        <RevisionGuia guia={guia} ficha={ficha} />
                      </div>
                    )}
                  </div>
                )}
                <div className={cn("flex min-h-0 w-full flex-col items-center gap-4", revisando && responder ? "shrink-0 lg:w-[24rem]" : "flex-1")}>
                  <div className={cn("scale-75", responder && "max-lg:hidden", revisando && "hidden")}>
                    <AnimacionVoz fase={fase} />
                  </div>
                  <p aria-live="polite" className={cn("text-section text-tinta font-semibold", !revisando && (responder ? "lg:-mt-6" : "-mt-6"))}>
                    {revisando && voz.transcribiendo ? t("ultimaFrase") : revisando ? t("revisar") : fase === "espera" ? t("abriendo") : propio(`fase.${fase}`)}
                  </p>

                  {!revisando ? (
                    <div className="rounded-card border-linea bg-card min-h-0 w-full flex-1 overflow-y-auto border p-4">
                      <p className="text-body text-tinta whitespace-pre-wrap">
                        {voz.texto || (!voz.parcial && <span className="text-tinta-3">{t("vacioEscuchando")}</span>)}
                        {voz.parcial && <span className="text-tinta-3"> {voz.parcial}</span>}
                      </p>
                    </div>
                  ) : (
                    <div className={cn("flex min-h-0 w-full flex-1 flex-col gap-1.5", responder && "max-lg:h-28 max-lg:flex-none")}>
                      <label htmlFor="transcripcion-entrevista" className="text-label text-tinta-2 font-medium">
                        {t("corregir")}
                      </label>
                      <Textarea
                        id="transcripcion-entrevista"
                        value={voz.texto}
                        onChange={(e) => voz.setTexto(e.target.value)}
                        className="min-h-0 flex-1 resize-none"
                      />
                    </div>
                  )}

                  {revisando && avisado && faltan.length > 0 && <AvisoObligatorias faltan={faltan} />}

                  {(error || voz.error) && (
                    <p role="alert" className="text-body bg-tinta text-background flex w-full items-start gap-2 rounded-control p-3">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      {voz.error === "permiso" ? t("error.permiso") : t(`error.${error ?? "error"}`)}
                    </p>
                  )}

                  <div className="flex w-full flex-wrap items-center justify-center gap-3">
                    {!revisando && !cerrando ? (
                      <Button type="button" variant="secondary" size="lg" onClick={pausar}>
                        <Pause className="size-4" />
                        {t("pausar")}
                      </Button>
                    ) : (
                      <Button type="button" variant="secondary" size="lg" onClick={seguir} disabled={cerrando}>
                        <Mic className="size-4" />
                        {t("seguir")}
                      </Button>
                    )}
                    {revisando || cerrando ? (
                      <Button type="button" size="lg" onClick={terminar} cargando={cerrando} disabled={voz.transcribiendo}>
                        <Sparkles className="size-4" />
                        {avisado && faltan.length > 0 ? <TerminarSinEllas /> : propio("terminar")}
                      </Button>
                    ) : (
                      <Button type="button" size="lg" onClick={pausar}>
                        {t("terminarYRevisar")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
