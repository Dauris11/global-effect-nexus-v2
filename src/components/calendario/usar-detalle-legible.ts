"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";

import type { Entrada } from "@/lib/calendario";
import { esEstadoConocido } from "@/lib/status-map";

/**
 * `detalle` es un código en eventos, reuniones y citas (`academico`, `en_revision`, `obligatoria`…) y un nombre en lo demás (proyecto,
 * materia). Aquí se traduce lo que es código, para que no llegue crudo a la pantalla.
 */
export function useDetalleLegible() {
  const t = useTranslations("calendar");
  const tEstados = useTranslations("estados");

  return useCallback(
    ({ origen, detalle }: Pick<Entrada, "origen" | "detalle">): string | null => {
      if (!detalle) return null;
      if (origen === "cita") return esEstadoConocido(detalle) ? tEstados(detalle) : detalle.replace(/_/g, " ");

      const clave = origen === "evento" ? `eventType.${detalle}` : origen === "reunion" ? `meetingType.${detalle}` : origen === "reunion_mensual" ? `monthlyMeeting.${detalle}` : null;

      return clave && t.has(clave as never) ? t(clave as never) : detalle;
    },
    [t, tEstados],
  );
}
