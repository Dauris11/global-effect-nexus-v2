"use client";

import { useActionState, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "@/components/ui/icon";
import type { EstadoAnuncio } from "@/server/landing/acciones";

/**
 * Botón que lanza una acción sin campos que rellenar: activar, mover, borrar.
 *
 * Cada uno es su propio `form`, y no un `onClick`, para que funcione sin
 * JavaScript. `confirmacion` abre antes un diálogo.
 */
export function BotonAccion({
  accion,
  campos,
  etiqueta,
  icono: Icono,
  soloIcono = false,
  destructivo = false,
  confirmacion,
}: {
  accion: (previo: EstadoAnuncio, datos: FormData) => Promise<EstadoAnuncio>;
  campos: Record<string, string>;
  etiqueta: string;
  icono: React.ComponentType<{ className?: string }>;
  soloIcono?: boolean;
  destructivo?: boolean;
  confirmacion?: string;
}) {
  const t = useTranslations("announcements");
  const formRef = useRef<HTMLFormElement>(null);
  const confirmandoRef = useRef(false);
  const [confirmarAbierto, setConfirmarAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoAnuncio, FormData>(
    accion,
    { estado: "inicial" },
  );

  return (
    <>
      <form
        ref={formRef}
        action={enviar}
        onSubmit={(evento) => {
          if (confirmacion && !confirmandoRef.current) {
            evento.preventDefault();
            setConfirmarAbierto(true);
            return;
          }
          confirmandoRef.current = false;
        }}
        className="contents"
      >
        {Object.entries(campos).map(([nombre, valor]) => (
          <input key={nombre} type="hidden" name={nombre} value={valor} />
        ))}

        <Button
          type="submit"
          variant="ghost"
          size={soloIcono ? "icon" : "sm"}
          cargando={enviando}
          aria-label={soloIcono ? etiqueta : undefined}
          title={soloIcono ? etiqueta : undefined}
          className={destructivo ? "text-destructive hover:text-destructive" : ""}
        >
          {enviando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Icono className="size-4" />
          )}
          {!soloIcono && etiqueta}
        </Button>

        {(estado.estado === "no_encontrado" ||
          estado.estado === "no_permitido") && (
          <span role="alert" className="text-destructive text-xs">
            {estado.estado === "no_encontrado"
              ? t("errNotFound")
              : t("errNotAllowed")}
          </span>
        )}
      </form>

      {confirmacion && (
        <DialogoConfirmacion
          abierto={confirmarAbierto}
          alCambiar={setConfirmarAbierto}
          titulo={etiqueta}
          mensaje={confirmacion}
          etiquetaConfirmar={etiqueta}
          destructivo={destructivo}
          cargando={enviando}
          alConfirmar={() => {
            confirmandoRef.current = true;
            setConfirmarAbierto(false);
            formRef.current?.requestSubmit();
          }}
        />
      )}
    </>
  );
}
