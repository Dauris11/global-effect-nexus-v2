import { AlertCircle, CheckCircle2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { ALERTA_RIESGO } from "@/lib/paleta";
import { cn } from "@/lib/utils";
import type { Cumplimiento360 } from "@/server/global360/minimo";

/** Cómo va el becado con sus 2 clases de Global Effect 360 del cuatrimestre. Son de la Fundación: la carrera no cuenta. */
export function AvisoMinimo360({ cumplimiento }: { cumplimiento: Cumplimiento360 }) {
  const t = useTranslations("studentPortal.quarterlyRequirement");

  if (!cumplimiento.aplica) return null;

  const datos = { taken: cumplimiento.tomadas, min: cumplimiento.minimo, term: cumplimiento.periodoNombre ?? t("currentTerm") };

  if (cumplimiento.cumplido) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-control border border-marca-500/30 bg-marca-50 p-4 text-sm text-marca-700">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-marca-600" aria-hidden />
        <p className="font-semibold">{t("metTitle", datos)}</p>
      </div>
    );
  }

  return (
    <div role="status" className={cn("flex items-start gap-3 rounded-control p-4 text-sm", ALERTA_RIESGO.contenedor)}>
      <AlertCircle className={cn("mt-0.5 size-5 shrink-0", ALERTA_RIESGO.icono)} aria-hidden />
      <div className="space-y-0.5">
        <p className="font-semibold">{t("pendingTitle", { ...datos, missing: cumplimiento.faltantes })}</p>
        <p>{t("notCareer")}</p>
      </div>
    </div>
  );
}
