"use client";

import { useActionState, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ImageUp, Loader2, Send } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { MAXIMO_EVIDENCIA, TIPOS_EVIDENCIA } from "@/lib/servicio-mensual";
import { cn } from "@/lib/utils";
import { subirEvidenciaServicio, type EstadoAccionServicio } from "@/server/bienestar/evidencias-acciones";

/**
 * Formulario para subir la evidencia del servicio del mes.
 *
 * En el teléfono, `accept` con imágenes abre directamente la cámara o la galería:
 * es lo que va a hacer el estudiante justo después de limpiar. El tamaño y el tipo
 * se avisan aquí antes de subir 10 MB por datos móviles, pero quien decide es el
 * servidor.
 */
export function SubirEvidencia() {
  const t = useTranslations("servicioMensual");
  const formulario = useRef<HTMLFormElement>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [archivoMalo, setArchivoMalo] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoAccionServicio, FormData>(async (previo, datos) => {
    const resultado = await subirEvidenciaServicio(previo, datos);

    if (resultado.estado === "ok") {
      formulario.current?.reset();
      setVista(null);
    }

    return resultado;
  }, { estado: "inicial" });

  const alElegir = (evento: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = evento.target.files?.[0];

    setVista((previa) => {
      if (previa) URL.revokeObjectURL(previa);

      return archivo?.type.startsWith("image/") ? URL.createObjectURL(archivo) : null;
    });
    setArchivoMalo(
      !!archivo && (archivo.size > MAXIMO_EVIDENCIA || !(TIPOS_EVIDENCIA as readonly string[]).includes(archivo.type)),
    );
  };

  const error =
    archivoMalo || estado.estado === "archivo"
      ? t("errorArchivo")
      : estado.estado === "sin_expediente"
        ? t("errorSinExpediente")
        : estado.estado === "error"
          ? t("errorGeneral")
          : estado.estado === "invalido" || estado.estado === "no_permitido"
            ? t("errorInvalido")
            : null;

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="space-y-0.5">
        <h2 className="text-section font-semibold">{t("subirTitulo")}</h2>
        <p className="text-meta">{t("subirAyuda")}</p>
      </div>

      <form ref={formulario} action={enviar} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="evidencia-archivo">{t("archivo")}</Label>
          <label
            htmlFor="evidencia-archivo"
            className={cn(
              "flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-card border border-dashed border-linea-fuerte bg-muted/40 p-4 text-center text-tinta-2 transition-colors hover:border-marca-500 hover:text-tinta focus-within:ring-2 focus-within:ring-ring",
              vista && "p-0",
            )}
          >
            {vista ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista local (blob:), no pasa por el optimizador
              <img src={vista} alt="" className="max-h-64 w-full object-cover" />
            ) : (
              <>
                <ImageUp aria-hidden className="size-6" />
                <span className="text-label">{t("archivo")}</span>
              </>
            )}
            <Input
              id="evidencia-archivo"
              name="archivo"
              type="file"
              required
              accept={TIPOS_EVIDENCIA.join(",")}
              onChange={alElegir}
              className="sr-only"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="evidencia-descripcion">{t("descripcion")}</Label>
          <Textarea
            id="evidencia-descripcion"
            name="descripcion"
            maxLength={500}
            rows={2}
            placeholder={t("descripcionPlaceholder")}
          />
        </div>

        {error && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{error}</span>
          </p>
        )}
        {estado.estado === "ok" && (
          <p role="status" className="text-label flex items-center gap-2 text-tinta">
            <CheckCircle2 aria-hidden className="size-4 text-status-success" />
            {t("enviada")}
          </p>
        )}

        <Button type="submit" disabled={enviando || archivoMalo} className="w-full sm:w-auto">
          {enviando ? <Loader2 className="animate-spin" /> : <Send />}
          {t("enviar")}
        </Button>
      </form>
    </Card>
  );
}
