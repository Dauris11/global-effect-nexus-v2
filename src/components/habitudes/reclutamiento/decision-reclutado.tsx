"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Printer, XCircle } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { filtrarCandidatoHabitudesAction } from "@/server/habitudes/reclutamiento-acciones";

/** Imprimir la ficha para llevarla a la entrevista: el armazón y los botones no salen en papel. */
export function BotonImprimir() {
  const t = useTranslations("habitudes.recruitment");

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => window.print()} className="print:hidden">
      <Printer aria-hidden />
      {t("printBtn")}
    </Button>
  );
}

/**
 * Primer filtro, de Administración (`expedientes.escribir`, lo vuelve a exigir la acción):
 * «Pasa a entrevista» lleva la ficha a `postulado`; «Rechazar» la retira con motivo obligatorio.
 */
export function DecisionReclutado({ id, nombre }: { id: string; nombre: string }) {
  const t = useTranslations("habitudes.recruitment");
  const router = useRouter();
  const avisar = useToast();
  const [dialogo, setDialogo] = useState<"aprobar" | "rechazar" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, iniciar] = useTransition();

  const decidir = (decision: "aprobar" | "rechazar") =>
    iniciar(async () => {
      const datos = new FormData();

      datos.set("estudiante_id", id);
      datos.set("decision", decision);
      if (decision === "rechazar") datos.set("motivo", motivo);
      const r = await filtrarCandidatoHabitudesAction({ estado: "inicial" }, datos);

      if (r.estado === "ok") {
        setDialogo(null);
        setMotivo("");
        avisar({ titulo: t(decision === "aprobar" ? "interviewOk" : "rejectedOk") });
        router.refresh();
      } else {
        avisar({ titulo: t(`errors.${r.estado === "inicial" ? "error" : r.estado}`) });
      }
    });

  return (
    <div className="rounded-card border border-linea bg-card p-4 shadow-card print:hidden sm:p-5">
      <p className="text-label mb-3 font-semibold">{t("decisionTitle")}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" size="lg" onClick={() => setDialogo("aprobar")} disabled={enviando} className="sm:flex-none">
          <CheckCircle2 aria-hidden />
          {t("passToInterview")}
        </Button>
        <Button type="button" size="lg" variant="outline" onClick={() => setDialogo("rechazar")} disabled={enviando} className="sm:flex-none">
          <XCircle aria-hidden />
          {t("rejectBtn")}
        </Button>
      </div>

      <DialogoConfirmacion
        abierto={dialogo === "aprobar"}
        alCambiar={(o) => !o && setDialogo(null)}
        titulo={t("confirmInterviewTitle")}
        mensaje={t("confirmInterviewDesc", { name: nombre })}
        etiquetaConfirmar={t("passToInterview")}
        etiquetaCancelar={t("cancel")}
        cargando={enviando}
        alConfirmar={() => decidir("aprobar")}
      />
      <DialogoConfirmacion
        abierto={dialogo === "rechazar"}
        alCambiar={(o) => !o && setDialogo(null)}
        titulo={t("modalRejectTitle")}
        mensaje={t("modalRejectDesc")}
        etiquetaConfirmar={t("rejectBtn")}
        etiquetaCancelar={t("cancel")}
        destructivo
        cargando={enviando}
        conMotivo
        etiquetaMotivo={t("rejectReasonLabel")}
        placeholderMotivo={t("rejectReasonPlaceholder")}
        valorMotivo={motivo}
        alCambiarMotivo={setMotivo}
        alConfirmar={() => decidir("rechazar")}
      />
    </div>
  );
}
