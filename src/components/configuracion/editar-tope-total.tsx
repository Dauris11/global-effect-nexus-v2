"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Gauge, Save } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardarTopeTotal, type EstadoPlan } from "@/server/servicios/acciones";

/** Desde cuánto avisar por la suma de todos los servicios. Vaciarlo lo quita. */
export function EditarTopeTotal({ tope }: { tope: number | null }) {
  const t = useTranslations("servicios");
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState(tope?.toString() ?? "");
  const [estado, enviar, enviando] = useActionState<EstadoPlan, FormData>(
    async (previo, datos) => {
      const r = await guardarTopeTotal(previo, datos);

      if (r.estado === "ok") {
        setAbierto(false);
        avisar({ titulo: t("gastos.topeGuardado") });
      }

      return r;
    },
    { estado: "inicial" },
  );

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAbierto(true)}>
        <Gauge aria-hidden />
        {t(tope === null ? "gastos.ponerTope" : "gastos.cambiarTope")}
      </Button>
      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t("gastos.topeMes")} icon={Gauge} submitLabel={t("gastos.guardarTope")} submitIcon={<Save aria-hidden />} pending={enviando} action={enviar}>
        <div className="space-y-1.5">
          <Label htmlFor="tope-total">{t("plan.tope")}</Label>
          <Input id="tope-total" name="tope" inputMode="decimal" maxLength={8} value={valor} onChange={(e) => setValor(e.target.value)} aria-describedby="tope-total-ayuda" />
          <p id="tope-total-ayuda" className="text-meta">
            {t("plan.topeAyuda")}
          </p>
        </div>
        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className="text-label text-status-danger-fg">
            {t(`plan.error.${estado.estado}`)}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
