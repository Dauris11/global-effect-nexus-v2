"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { Button } from "@/components/ui/button";
import { Save, Users } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { guardarGrupos, type EstadoExcusa } from "@/server/bienestar/excusas-acciones";

/** El grupo (ciclo de la Academia de Liderazgo) de todos los becados en un solo panel, sin abrir expediente por expediente. */
export function AsignarGrupos({ estudiantes, actual }: { estudiantes: readonly { id: string; nombre: string; grupo: number | null }[]; actual: number }) {
  const t = useTranslations("servicioMensual.grupos");
  const [abierto, setAbierto] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoExcusa, FormData>(async (previo, datos) => {
    const r = await guardarGrupos(previo, datos);

    if (r.estado === "ok") setAbierto(false);

    return r;
  }, { estado: "inicial" });

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
        <Users aria-hidden />
        {t("boton")}
      </Button>
      <SidePanelForm open={abierto} onOpenChange={setAbierto} title={t("titulo")} description={t("ayuda", { n: actual })} icon={Users} submitLabel={t("guardar")} submitIcon={<Save aria-hidden />} pending={enviando} action={enviar}>
        <ul className="divide-y divide-linea">
          {estudiantes.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2">
              <label htmlFor={`grupo-${e.id}`} className="min-w-0 flex-1 text-sm">
                {e.nombre}
              </label>
              <Input id={`grupo-${e.id}`} name={`grupo:${e.id}`} type="number" inputMode="numeric" min={1} max={actual} defaultValue={e.grupo ?? ""} className="w-24 text-center" />
            </li>
          ))}
        </ul>
        {estado.estado !== "inicial" && estado.estado !== "ok" && (
          <p role="alert" className="text-label text-status-danger-fg">
            {t("error", { n: actual })}
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
