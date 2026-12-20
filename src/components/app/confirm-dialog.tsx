"use client";

import { useState } from "react";
import { AlertTriangle } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Popup de confirmación / aviso in-app. Sustituye cualquier `window.confirm`,
 * `prompt` o `alert` nativo del navegador manteniendo diseño, accesibilidad y
 * bloqueo seguro durante operaciones asíncronas.
 */
export function DialogoConfirmacion({
  abierto,
  alCambiar,
  titulo,
  mensaje,
  etiquetaConfirmar,
  etiquetaCancelar,
  destructivo = false,
  cargando = false,
  soloAviso = false,
  conMotivo = false,
  etiquetaMotivo,
  placeholderMotivo,
  valorMotivo = "",
  alCambiarMotivo,
  alConfirmar,
  children,
}: {
  abierto: boolean;
  alCambiar: (abierto: boolean) => void;
  titulo: string;
  mensaje?: string;
  etiquetaConfirmar?: string;
  etiquetaCancelar?: string;
  destructivo?: boolean;
  cargando?: boolean;
  soloAviso?: boolean;
  conMotivo?: boolean;
  etiquetaMotivo?: string;
  placeholderMotivo?: string;
  valorMotivo?: string;
  alCambiarMotivo?: (valor: string) => void;
  alConfirmar?: () => void | Promise<void>;
  /** Campos propios entre el mensaje y el motivo (p. ej. elegir el motivo de una descalificación). */
  children?: React.ReactNode;
}) {
  const t = useTranslations("appUi.confirm");
  const [errorMotivo, setErrorMotivo] = useState(false);

  const manejarConfirmar = async () => {
    if (conMotivo && !valorMotivo.trim()) {
      setErrorMotivo(true);
      return;
    }
    setErrorMotivo(false);
    await alConfirmar?.();
  };

  return (
    <Dialog
      open={abierto}
      onOpenChange={(next) => {
        if (!cargando) {
          setErrorMotivo(false);
          alCambiar(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {mensaje && (
            <div className="flex items-start gap-2.5 text-sm text-tinta-2">
              {destructivo && (
                <AlertTriangle
                  aria-hidden
                  className="text-tinta mt-0.5 size-4 shrink-0"
                />
              )}
              <p className="leading-relaxed">{mensaje}</p>
            </div>
          )}

          {children}

          {conMotivo && (
            <div className="space-y-1.5">
              {etiquetaMotivo && <Label htmlFor="dialogo-confirmacion-motivo">{etiquetaMotivo}</Label>}
              <Textarea
                id="dialogo-confirmacion-motivo"
                rows={3}
                value={valorMotivo}
                onChange={(e) => {
                  setErrorMotivo(false);
                  alCambiarMotivo?.(e.target.value);
                }}
                placeholder={placeholderMotivo}
              />
              {errorMotivo && (
                <p role="alert" className="text-tinta text-xs font-medium">
                  {t("reasonRequired")}
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          {soloAviso ? (
            <Button type="button" onClick={() => alCambiar(false)}>
              {etiquetaCancelar ?? t("close")}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={cargando}
                onClick={() => alCambiar(false)}
              >
                {etiquetaCancelar ?? t("cancel")}
              </Button>
              <Button
                type="button"
                variant={destructivo ? "destructive" : "default"}
                cargando={cargando}
                onClick={() => void manejarConfirmar()}
              >
                {cargando
                  ? t("processing")
                  : (etiquetaConfirmar ?? (destructivo ? t("delete") : t("confirm")))}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
