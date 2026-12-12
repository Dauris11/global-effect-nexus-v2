"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { useTranscripcion } from "@/components/ia/use-voz";
import { AnimacionVoz } from "@/components/ia/ventana-conversacion";
import { Button } from "@/components/ui/button";
import { AlertCircle, Info, Mic, Pause, Sparkles, X } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { clavePapelPendiente, type ExpedienteLeido } from "@/lib/expediente-papel";
import { cerrarEntrevistaAction, type EstadoEntrevista } from "@/server/expedientes/acciones-entrevista";

/**
 * Entrevista de ingreso con Elly (dic 2026): Elly escucha la entrevista a un estudiante nuevo, la transcribe en vivo
 * y, al terminar, propone los datos de la ficha. A pantalla completa, como la conversación por voz.
 *
 * Primero un aviso: hay que decirle a la persona entrevistada que Elly está escuchando y tomando nota. Mientras
 * escucha se puede pausar; al pausar, lo transcrito se puede corregir a mano. «Terminar y llenar la ficha» guarda
 * la transcripción en el historial y abre el expediente en edición con los campos vacíos rellenados y marcados,
 * para revisarlos antes de guardar (el mismo camino que el expediente en papel). Nada se guarda solo.
 *
 * Desde el reclutamiento de Habitudes se pasa `cerrar` (su propia acción, con su puerta) y `alLeer`: el formulario
 * guiado recibe la lectura en el acto, sin recargar, porque la ficha puede no existir todavía.
 */
export function EntrevistaElly({
  estudianteId,
  idioma,
  cerrar,
  alLeer,
  abrirAlInicio = false,
}: {
  estudianteId?: string;
  idioma: "es" | "en";
  cerrar?: (transcripcion: string) => Promise<EstadoEntrevista>;
  alLeer?: (leido: ExpedienteLeido, transcripcion: string) => void;
  abrirAlInicio?: boolean;
}) {
  const t = useTranslations("entrevistaElly");
  const [abierta, setAbierta] = useState(abrirAlInicio);
  const [empezada, setEmpezada] = useState(false);
  const [error, setError] = useState<EstadoEntrevista["estado"] | null>(null);
  const [cerrando, iniciarCierre] = useTransition();
  const voz = useTranscripcion(idioma);

  const empezar = () => {
    setEmpezada(true);
    setError(null);
    voz.iniciar();
  };

  const salir = () => {
    voz.pausar();
    setAbierta(false);
  };

  const terminar = () => {
    voz.pausar();
    const texto = `${voz.texto} ${voz.parcial}`.trim();

    if (!texto) return setError("vacia");
    iniciarCierre(async () => {
      const r = await (cerrar ? cerrar(texto) : estudianteId ? cerrarEntrevistaAction(estudianteId, texto) : Promise.resolve<EstadoEntrevista>({ estado: "invalida" })).catch(
        (): EstadoEntrevista => ({ estado: "error" }),
      );

      if (r.estado !== "ok") return setError(r.estado);
      if (alLeer) {
        alLeer(r.leido, texto);
        voz.setTexto("");
        setEmpezada(false);
        setAbierta(false);
        return;
      }
      if (!estudianteId) return;
      window.sessionStorage.setItem(clavePapelPendiente(estudianteId), JSON.stringify(r.leido));
      // Recarga completa: el formulario aplica la lectura pendiente al montarse en modo edición.
      window.location.assign(`${window.location.pathname}?editar=1`);
    });
  };

  const fase = cerrando ? "pensando" : voz.escuchando ? "escuchando" : "espera";

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAbierta(true)} disabled={!voz.soporta} title={voz.soporta ? undefined : t("sinSoporte")}>
        <Mic className="size-4" />
        {t("abrir")}
      </Button>

      <DialogPrimitive.Root open={abierta} onOpenChange={(v) => (v ? setAbierta(true) : salir())}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="bg-background fixed inset-0 z-[80] flex flex-col items-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none"
          >
            <div className="flex w-full max-w-3xl items-center gap-2">
              <Sparkles className="text-marca-500 size-5" />
              <DialogPrimitive.Title className="text-section text-tinta flex-1 font-semibold">{t("titulo")}</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="ghost" size="icon" aria-label={t("salir")}>
                  <X className="size-5" />
                </Button>
              </DialogPrimitive.Close>
            </div>

            {!empezada ? (
              <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 text-center">
                <AnimacionVoz fase="espera" />
                <p className="text-body text-tinta-2 flex items-start gap-2 rounded-card bg-marca-50 p-4 text-left text-marca-700">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  {t("aviso")}
                </p>
                <Button type="button" size="lg" onClick={empezar}>
                  <Mic className="size-4" />
                  {t("empezar")}
                </Button>
              </div>
            ) : (
              <div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col items-center gap-4 pt-4">
                <div className="scale-75">
                  <AnimacionVoz fase={fase} />
                </div>
                <p aria-live="polite" className="text-section text-tinta -mt-6 font-semibold">
                  {t(`fase.${fase}`)}
                </p>

                {voz.escuchando ? (
                  <div className="rounded-card border-linea bg-card min-h-0 w-full flex-1 overflow-y-auto border p-4">
                    <p className="text-body text-tinta whitespace-pre-wrap">
                      {voz.texto || (!voz.parcial && <span className="text-tinta-3">{t("vacioEscuchando")}</span>)}
                      {voz.parcial && <span className="text-tinta-3"> {voz.parcial}</span>}
                    </p>
                  </div>
                ) : (
                  <div className="flex min-h-0 w-full flex-1 flex-col gap-1.5">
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

                {(error || voz.error) && (
                  <p role="alert" className="text-body bg-tinta text-background flex w-full items-start gap-2 rounded-control p-3">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    {voz.error === "permiso" ? t("error.permiso") : t(`error.${error ?? "error"}`)}
                  </p>
                )}

                <div className="flex w-full flex-wrap items-center justify-center gap-3">
                  {voz.escuchando ? (
                    <Button type="button" variant="secondary" size="lg" onClick={voz.pausar}>
                      <Pause className="size-4" />
                      {t("pausar")}
                    </Button>
                  ) : (
                    <Button type="button" variant="secondary" size="lg" onClick={voz.iniciar} disabled={cerrando}>
                      <Mic className="size-4" />
                      {t("seguir")}
                    </Button>
                  )}
                  <Button type="button" size="lg" onClick={terminar} cargando={cerrando}>
                    <Sparkles className="size-4" />
                    {t("terminar")}
                  </Button>
                </div>
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
