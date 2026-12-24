"use client";

import { useActionState, useId, useState } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Pencil, Save } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MontosServicio } from "@/lib/gastos-servicios";
import { RENOVACIONES, type PlanServicio, type Renovacion } from "@/lib/servicios-externos";
import { guardarPlanServicio, type EstadoPlan } from "@/server/servicios/acciones";

/** El lápiz de un servicio: qué plan se contrató, quién lo paga y cuándo se renueva. Vaciarlo todo quita lo anotado. */
export function EditarPlanServicio({ clave, nombre, plan, montos }: { clave: string; nombre: string; plan: PlanServicio | null; montos: MontosServicio }) {
  const t = useTranslations("servicios.plan");
  const avisar = useToast();
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [cada, setCada] = useState<Renovacion>(plan?.cada ?? "ninguna");
  // Controlados: tras un error, React vacía los campos sueltos de un formulario con acción.
  const [textos, setTextos] = useState({ plan: plan?.plan ?? "", pagador: plan?.pagador ?? "", renueva_en: plan?.renueva_en ?? "", costo: montos.costo?.toString() ?? "", tope: montos.tope?.toString() ?? "" });
  const [estado, enviar, enviando] = useActionState<EstadoPlan, FormData>(
    async (previo, datos) => {
      const r = await guardarPlanServicio(previo, datos);

      if (r.estado === "ok") {
        setAbierto(false);
        avisar({ titulo: t("guardado") });
      }

      return r;
    },
    { estado: "inicial" },
  );
  const campo = (clave: keyof typeof textos) => ({
    id: `${id}-${clave}`,
    name: clave,
    value: textos[clave],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setTextos((x) => ({ ...x, [clave]: e.target.value })),
  });

  return (
    <>
      <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => setAbierto(true)} aria-label={t("editar", { nombre })} title={t("editar", { nombre })}>
        <Pencil aria-hidden className="size-4" />
      </Button>
      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t("titulo", { nombre })} icon={Pencil} submitLabel={t("guardar")} submitIcon={<Save aria-hidden />} pending={enviando} action={enviar}>
        <div className="space-y-1.5">
          <input type="hidden" name="clave" value={clave} />
          <Label htmlFor={`${id}-plan`}>{t("contratado")}</Label>
          <Input {...campo("plan")} maxLength={80} placeholder={t("contratadoEjemplo")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-pagador`}>{t("pagador")}</Label>
          <Input {...campo("pagador")} maxLength={120} aria-describedby={`${id}-ayuda`} />
          <p id={`${id}-ayuda`} className="text-meta">
            {t("pagadorAyuda")}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-cada`}>{t("renovacion")}</Label>
          <select id={`${id}-cada`} name="cada" value={cada} onChange={(e) => setCada(e.target.value as Renovacion)} className="campo w-full">
            {RENOVACIONES.map((r) => (
              <option key={r} value={r}>
                {t(`cada.${r}`)}
              </option>
            ))}
          </select>
        </div>
        {cada !== "ninguna" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-renueva_en`}>{t("fecha")}</Label>
              <Input {...campo("renueva_en")} type="date" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-costo`}>{t(`costo.${cada}`)}</Label>
              <Input {...campo("costo")} inputMode="decimal" maxLength={8} />
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-tope`}>{t("tope")}</Label>
          <Input {...campo("tope")} inputMode="decimal" maxLength={8} aria-describedby={`${id}-ayuda-tope`} />
          <p id={`${id}-ayuda-tope`} className="text-meta">
            {t(clave === "claude" ? "topeAyudaClaude" : clave === "puertaIa" || clave === "elevenlabs" ? "topeAyudaVoz" : "topeAyuda")}
          </p>
        </div>
        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className="text-label text-status-danger-fg">
            {t(`error.${estado.estado}`)}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
