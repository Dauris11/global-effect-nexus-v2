"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Camera, Loader2 } from "@/components/ui/icon";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { OrigenClase } from "@/lib/clases";
import { codificarReferencia } from "@/lib/subidas";
import { guardarPortadaClase } from "@/server/profesor/acciones";

/**
 * Botón compacto para subir o cambiar la imagen de portada de una clase desde
 * la tarjeta del docente sin abrir otra pantalla. La cabecera de la tarjeta no
 * tiene sitio para una zona de arrastre: el botón abre un diálogo con el campo de
 * archivo de todo el portal (arrastre, vista previa y barra de progreso real), y
 * la portada se guarda en cuanto la imagen termina de subir.
 */
export function BotonPortadaClase({
  origen,
  claseId,
  etiqueta,
  etiquetaSubiendo,
  etiquetaError,
}: {
  origen: OrigenClase;
  claseId: string;
  etiqueta: string;
  etiquetaSubiendo: string;
  etiquetaError: string;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState(false);
  const [pendiente, iniciarTransicion] = useTransition();

  return (
    <div className="relative z-10 flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendiente}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setError(false);
          setAbierto(true);
        }}
        className="inline-flex items-center gap-1 rounded-full bg-tinta/80 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-tinta"
      >
        {pendiente ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Camera className="size-4" />
        )}
        {pendiente ? etiquetaSubiendo : etiqueta}
      </button>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{etiqueta}</DialogTitle>
          </DialogHeader>
          {/* Lo mismo que acepta `guardarPortadaClase` (TIPOS_PORTADA y MAXIMO_PORTADA de 2 MB). */}
          <CampoArchivo
            name="portada"
            tipo="imagen"
            extensiones={["jpg", "jpeg", "png", "webp"]}
            maxMb={2}
            deshabilitado={pendiente}
            onCambio={(refs) => {
              const ref = refs[0];
              if (!ref) return;
              setError(false);
              const fd = new FormData();
              fd.set("origen", origen);
              fd.set("clase_id", claseId);
              fd.set("portada", codificarReferencia(ref));
              iniciarTransicion(async () => {
                const res = await guardarPortadaClase(fd);
                if (res.estado !== "ok") {
                  setError(true);
                  return;
                }
                setAbierto(false);
                router.refresh();
              });
            }}
          />
          {error && (
            <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
              <AlertCircle aria-hidden className="size-4 shrink-0" />
              {etiquetaError}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
