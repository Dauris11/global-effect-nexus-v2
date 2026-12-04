"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "@/components/ui/icon";

import type { OrigenClase } from "@/lib/clases";
import { guardarPortadaClase } from "@/server/profesor/acciones";

/**
 * Botón compacto para subir o cambiar la imagen de portada de una clase desde
 * la tarjeta del docente sin abrir otra pantalla.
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState(false);
  const [pendiente, iniciarTransicion] = useTransition();

  function alSeleccionar(archivo: File | undefined) {
    if (!archivo) return;
    setError(false);

    const fd = new FormData();
    fd.set("origen", origen);
    fd.set("clase_id", claseId);
    fd.set("portada", archivo);

    iniciarTransicion(async () => {
      const res = await guardarPortadaClase(fd);
      if (res.estado !== "ok") {
        setError(true);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="relative z-10 flex flex-col items-end gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => alSeleccionar(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={pendiente}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          inputRef.current?.click();
        }}
        className="inline-flex items-center gap-1 rounded-full bg-tinta/80 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-tinta"
      >
        {pendiente ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Camera className="size-4" />
        )}
        {pendiente ? etiquetaSubiendo : etiqueta}
      </button>
      {error && (
        <span className="rounded bg-tinta/90 px-2 py-0.5 text-[10px] text-white" role="alert">
          {etiquetaError}
        </span>
      )}
    </div>
  );
}
