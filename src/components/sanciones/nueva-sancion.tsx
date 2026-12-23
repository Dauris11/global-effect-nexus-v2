"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { CamposSancion } from "@/components/sanciones/campos-sancion";
import { Button } from "@/components/ui/button";
import { FileWarning, Send } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { SelectBuscable } from "@/components/ui/select-buscable";
import { ALERTA_RIESGO } from "@/lib/paleta";
import type { MotivoSancion } from "@/lib/sanciones";
import { crearSancion } from "@/server/sanciones/acciones";

type Becado = { id: string; nombre: string; con_cuenta: boolean };

/** Botón y panel para poner una sanción: a un estudiante ya elegido (En riesgo) o eligiéndolo de la lista. */
export function NuevaSancion({ estudiante, becados = [], motivoInicial, variante = "default", tamano = "md" }: { estudiante?: Becado; becados?: readonly Becado[]; motivoInicial?: MotivoSancion; variante?: "default" | "outline"; tamano?: "sm" | "md" }) {
  const t = useTranslations("sanciones");
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, empezar] = useTransition();
  const quien = estudiante ?? becados.find((b) => b.id === elegido) ?? null;

  const enviar = (datos: FormData) => {
    setError(null);
    empezar(async () => {
      const r = await crearSancion({ estado: "inicial" }, datos);

      if (r.estado !== "ok") return setError(t(`error.${r.estado === "inicial" ? "error" : r.estado}`));
      setAbierto(false);
      setElegido("");
      avisar({ titulo: r.avisado ? t("enviada") : t("guardadaSinAviso") });
    });
  };

  return (
    <>
      <Button type="button" variant={variante} size={tamano} onClick={() => setAbierto(true)}>
        <FileWarning aria-hidden />
        {t("nueva")}
      </Button>
      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("nueva")}
        description={estudiante ? t("para", { nombre: estudiante.nombre }) : undefined}
        icon={FileWarning}
        submitLabel={t("enviar")}
        submitIcon={<Send aria-hidden />}
        pending={enviando}
        action={enviar}
      >
        {estudiante ? (
          <input type="hidden" name="estudiante" value={estudiante.id} />
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="estudiante">{t("campoEstudiante")}</Label>
            <SelectBuscable
              id="estudiante"
              name="estudiante"
              required
              value={elegido}
              onChange={setElegido}
              opciones={becados.map((b) => ({ value: b.id, label: b.nombre }))}
              placeholder={t("elegirEstudiante")}
              placeholderBuscar={t("buscarEstudiante")}
              sinResultados={t("sinResultados")}
            />
          </div>
        )}
        <CamposSancion motivoInicial={motivoInicial} conCuenta={quien ? quien.con_cuenta : null} />
        {error && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <span className={ALERTA_RIESGO.texto}>{error}</span>
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
