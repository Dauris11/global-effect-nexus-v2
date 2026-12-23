"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { CamposCatalogo, type CatalogoDelFormulario } from "@/components/expedientes/campos-catalogo";
import { Button } from "@/components/ui/button";
import { GraduationCap, Save } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { pasarABecado, type EstadoBecado } from "@/server/personal/becado-acciones";

/** El externo que gana la beca: misma cuenta y mismo historial de 360, ahora con expediente de becado. */
export function PasarABecado({ usuarioId, hoy, catalogo }: { usuarioId: string; hoy: string; catalogo: CatalogoDelFormulario }) {
  const t = useTranslations("staff.becado");
  const avisar = useToast();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoBecado, FormData>(async (previo, datos) => {
    const r = await pasarABecado(previo, datos);

    if (r.estado === "ok") {
      setAbierto(false);
      avisar({ titulo: t("hecho") });
      router.push(`/estudiantes/expedientes/${r.estudianteId}`);
    }

    return r;
  }, { estado: "inicial" });

  return (
    <>
      <Button type="button" onClick={() => setAbierto(true)}>
        <GraduationCap aria-hidden />
        {t("boton")}
      </Button>
      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t("boton")} description={t("ayuda")} icon={GraduationCap} submitLabel={t("guardar")} submitIcon={<Save aria-hidden />} pending={enviando} action={enviar}>
        <input type="hidden" name="usuario" value={usuarioId} />
        <CamposCatalogo catalogo={catalogo} />
        <div className="space-y-1.5">
          <Label htmlFor="becado-fecha">{t("fecha")}</Label>
          <Input id="becado-fecha" name="fecha_ingreso" type="date" required defaultValue={hoy} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="becado-grupo">{t("grupo")}</Label>
          <Input id="becado-grupo" name="grupo" type="number" min={1} max={999} />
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
