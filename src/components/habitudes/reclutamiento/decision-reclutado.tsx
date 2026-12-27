"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Printer, XCircle } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { CamposNivel } from "@/components/habitudes/reclutamiento/nivel-reclutado";
import type { NivelEntrevista } from "@/lib/reclutamiento";
import { decidirEntrevistaAction, filtrarCandidatoHabitudesAction } from "@/server/habitudes/reclutamiento-acciones";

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

const MOTIVOS = ["indice_academico", "condicion_vida"] as const;
type Motivo = (typeof MOTIVOS)[number];

/**
 * Resultado de la entrevista, del reclutador (reunión del 20 dic 2026; la acción vuelve a comprobar que la ficha
 * sea suya). «Aprobar» pide el nivel (B1, B2 o B3) con su porqué y la pasa sola a Reclutado y a Administración; «Descalificar» pide el motivo (índice académico
 * o condición de vida) y una nota, que salen en el informe que se le entrega al joven.
 */
export function DecisionEntrevista({ id, nombre, condiciones }: { id: string; nombre: string; /** Lo recogido de su casa y su familia, a la vista al elegir el nivel. */ condiciones: React.ReactNode }) {
  const t = useTranslations("habitudes.recruitment");
  const router = useRouter();
  const avisar = useToast();
  const [dialogo, setDialogo] = useState<"aprobar" | "descalificar" | null>(null);
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [nota, setNota] = useState("");
  const [nivel, setNivel] = useState<NivelEntrevista | null>(null);
  const [porque, setPorque] = useState("");
  const [faltaNivel, setFaltaNivel] = useState(false);
  const [faltaMotivo, setFaltaMotivo] = useState(false);
  const [enviando, iniciar] = useTransition();

  const cerrar = () => {
    setDialogo(null);
    setMotivo(null);
    setNota("");
    setFaltaMotivo(false);
    setNivel(null);
    setPorque("");
    setFaltaNivel(false);
  };

  const decidir = (decision: "aprobar" | "descalificar") => {
    if (decision === "descalificar" && !motivo) {
      setFaltaMotivo(true);
      return;
    }
    if (decision === "aprobar" && (!nivel || !porque.trim())) {
      setFaltaNivel(true);
      return;
    }
    iniciar(async () => {
      const r = await decidirEntrevistaAction(id, decision, motivo, nota, nivel && { nivel, motivo: porque });

      if (r.estado === "ok") {
        cerrar();
        avisar({ titulo: t(decision === "aprobar" ? "interviewApprovedOk" : "disqualifiedOk") });
        router.refresh();
      } else {
        avisar({ titulo: t(`errors.${r.estado === "inicial" ? "error" : r.estado}`) });
      }
    });
  };

  return (
    <div className="rounded-card border border-linea bg-card p-4 shadow-card print:hidden sm:p-5">
      <p className="text-label mb-3 font-semibold">{t("interviewDecisionTitle")}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" size="lg" onClick={() => setDialogo("aprobar")} disabled={enviando} className="sm:flex-none">
          <CheckCircle2 aria-hidden />
          {t("interviewApprove")}
        </Button>
        <Button type="button" size="lg" variant="outline" onClick={() => setDialogo("descalificar")} disabled={enviando} className="sm:flex-none">
          <XCircle aria-hidden />
          {t("interviewDisqualify")}
        </Button>
      </div>

      <DialogoConfirmacion
        abierto={dialogo === "aprobar"}
        alCambiar={(o) => !o && cerrar()}
        titulo={t("interviewApproveTitle")}
        mensaje={t("interviewApproveDesc", { name: nombre })}
        etiquetaConfirmar={t("interviewApprove")}
        etiquetaCancelar={t("cancelBtn")}
        cargando={enviando}
        alConfirmar={() => decidir("aprobar")}
      >
        {condiciones}
        <CamposNivel nivel={nivel} alCambiarNivel={setNivel} motivo={porque} alCambiarMotivo={setPorque} falta={faltaNivel} />
      </DialogoConfirmacion>
      <DialogoConfirmacion
        abierto={dialogo === "descalificar"}
        alCambiar={(o) => !o && cerrar()}
        titulo={t("disqualifyTitle")}
        mensaje={t("disqualifyDesc", { name: nombre })}
        etiquetaConfirmar={t("interviewDisqualify")}
        etiquetaCancelar={t("cancelBtn")}
        destructivo
        cargando={enviando}
        conMotivo
        etiquetaMotivo={t("disqualifyNote")}
        placeholderMotivo={t("disqualifyNotePlaceholder")}
        valorMotivo={nota}
        alCambiarMotivo={setNota}
        alConfirmar={() => decidir("descalificar")}
      >
        <fieldset className="space-y-1.5">
          <legend className="text-label mb-1.5 font-medium text-tinta">{t("disqualifyReason")}</legend>
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {MOTIVOS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={motivo === m}
                onClick={() => {
                  setMotivo(m);
                  setFaltaMotivo(false);
                }}
                className={cn(
                  "h-10 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  motivo === m ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-campo bg-campo text-tinta-2 hover:bg-muted",
                )}
              >
                {t(`motivos.${m}`)}
              </button>
            ))}
          </div>
          {faltaMotivo && (
            <p role="alert" className="text-xs font-medium text-tinta">
              {t("errors.motivo_invalido")}
            </p>
          )}
        </fieldset>
      </DialogoConfirmacion>
    </div>
  );
}
