"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { useToast } from "@/components/app/toaster";
import { noAprobarPrecalificacion } from "@/server/habitudes/precalificacion-acciones";

/** No aprobar borra de verdad: la ventana dice qué se va y que no vuelve. */
export function NoAprobar({ quien, alCerrar, alBorrar }: { quien: { id: string; nombre: string } | null; alCerrar: () => void; alBorrar: () => void }) {
  const t = useTranslations("precalificacion.noAprobar");
  const avisar = useToast();
  const [borrando, borrar] = useTransition();

  return (
    <DialogoConfirmacion
      abierto={quien !== null}
      alCambiar={(v) => !v && alCerrar()}
      titulo={t("titulo", { nombre: quien?.nombre ?? "" })}
      mensaje={t("mensaje")}
      etiquetaConfirmar={t("confirmar")}
      destructivo
      cargando={borrando}
      alConfirmar={() =>
        borrar(async () => {
          const r = quien ? await noAprobarPrecalificacion(quien.id).catch(() => ({ estado: "error" }) as const) : ({ estado: "error" } as const);

          alCerrar();
          avisar({ titulo: t(`resultado.${r.estado}`) });
          if (r.estado === "ok" || r.estado === "no_encontrado") alBorrar();
        })
      }
    />
  );
}
