"use client";

import { useActionState, useState } from "react";
import { CalendarCog, Save } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ultimoDomingo, type FechasDelMes as Fechas } from "@/lib/servicio-mensual";
import { guardarFechasDelMes, type EstadoAccionServicio } from "@/server/bienestar/evidencias-acciones";

/**
 * Botón «Fechas del mes» y su panel: la reunión mensual (fecha, hora y lugar) y el límite del
 * servicio. Es lo que el estudiante ve como recordatorio en su portal y en `/inicio`.
 */
export function FechasDelMes({ mes, fechas }: { mes: string; fechas: Fechas | null }) {
  const t = useTranslations("servicioMensual");
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoAccionServicio, FormData>(async (previo, datos) => {
    const resultado = await guardarFechasDelMes(previo, datos);

    // Guardado: el panel se cierra solo; con error se queda abierto con el aviso.
    if (resultado.estado === "ok") setAbierto(false);

    return resultado;
  }, { estado: "inicial" });

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setAbierto(true)}>
        <CalendarCog />
        {t("admin.fechas")}
      </Button>

      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("admin.fechasTitulo", { mes })}
        submitLabel={t("admin.guardar")}
        submitIcon={<Save />}
        pending={enviando}
        action={enviar}
      >
        <input type="hidden" name="mes" value={mes} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="reunion_fecha">{t("admin.reunionFecha")}</Label>
            <Input id="reunion_fecha" name="reunion_fecha" type="date" defaultValue={fechas?.reunion_fecha ?? ultimoDomingo(mes)} />
            <p className="text-meta">{t("admin.reunionPropuesta")}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reunion_hora">{t("admin.reunionHora")}</Label>
            <Input id="reunion_hora" name="reunion_hora" type="time" defaultValue={fechas?.reunion_hora ?? ""} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reunion_lugar">{t("admin.reunionLugar")}</Label>
          <Input id="reunion_lugar" name="reunion_lugar" maxLength={200} defaultValue={fechas?.reunion_lugar ?? ""} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="servicio_limite">{t("admin.servicioLimite")}</Label>
          <Input id="servicio_limite" name="servicio_limite" type="date" defaultValue={fechas?.servicio_limite ?? ""} />
        </div>
        {(estado.estado === "invalido" || estado.estado === "error" || estado.estado === "no_permitido") && (
          <p role="alert" className="text-label text-status-danger-fg">
            {estado.estado === "no_permitido" ? t("admin.sinPermiso") : t("errorInvalido")}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
