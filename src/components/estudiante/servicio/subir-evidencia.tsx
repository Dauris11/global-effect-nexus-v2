"use client";

import { useActionState, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { MAXIMO_EVIDENCIA } from "@/lib/servicio-mensual";
import { subirEvidenciaServicio, type EstadoAccionServicio } from "@/server/bienestar/evidencias-acciones";

/**
 * Formulario para subir la evidencia del servicio del mes.
 *
 * En el teléfono, `accept` con imágenes ofrece la cámara o la galería: es lo que va a
 * hacer el estudiante justo después de limpiar. `CampoArchivo` avisa del tamaño y del
 * tipo antes de gastar datos móviles, pero quien decide es el servidor.
 */

/** Las extensiones de `TIPOS_EVIDENCIA` (jpeg, png, webp, pdf): el campo filtra por extensión, el servidor por tipo. */
const EXTENSIONES_EVIDENCIA = ["jpg", "jpeg", "png", "webp", "pdf"];
const MAXIMO_EVIDENCIA_MB = MAXIMO_EVIDENCIA / (1024 * 1024);

/** `meses`: los que el servidor acepta hoy; casi siempre uno. Con dos (falta corregir el anterior) se elige. */
export function SubirEvidencia({ meses }: { meses: readonly string[] }) {
  const t = useTranslations("servicioMensual");
  const formulario = useRef<HTMLFormElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoAccionServicio, FormData>(async (previo, datos) => {
    const resultado = await subirEvidenciaServicio(previo, datos);

    if (resultado.estado === "ok") {
      formulario.current?.reset();
    }

    return resultado;
  }, { estado: "inicial" });

  const error =
    estado.estado === "archivo"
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
        {meses.length > 1 ? (
          <div className="space-y-1.5">
            <Label htmlFor="evidencia-mes">{t("mesEvidencia")}</Label>
            <select id="evidencia-mes" name="mes" className="campo w-full sm:w-auto">
              {meses.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <input type="hidden" name="mes" value={meses[0]} />
        )}
        <CampoArchivo
          name="archivo"
          tipo="documento"
          etiqueta={t("archivo")}
          extensiones={EXTENSIONES_EVIDENCIA}
          maxMb={MAXIMO_EVIDENCIA_MB}
          requerido
          onSubiendoCambio={setSubiendo}
        />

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

        <Button type="submit" disabled={enviando || subiendo} className="w-full sm:w-auto">
          {enviando ? <Loader2 className="animate-spin" /> : <Send />}
          {t("enviar")}
        </Button>
      </form>
    </Card>
  );
}
