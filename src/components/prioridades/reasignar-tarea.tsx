"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { UserPlus } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import type { PrioridadItem } from "@/lib/prioridades/types";
import { useRouter } from "@/i18n/navigation";
import { personasParaReasignar, reasignarTarea } from "@/server/prioridades/acciones";

/** Pasar una tarea a otra persona sin salir de Inicio. La gente se pide al abrir: casi nadie abre este panel. */
export function ReasignarTarea({ item, onCerrar }: { item: PrioridadItem; onCerrar: () => void }) {
  const t = useTranslations("priorities");
  const avisar = useToast();
  const router = useRouter();
  const [personas, setPersonas] = useState<{ id: string; nombre: string }[] | null>(null);
  const [pendiente, transicion] = useTransition();
  const tareaId = item.id.split(":")[1];
  const de = item.responsableId ?? "";

  useEffect(() => {
    let vivo = true;
    personasParaReasignar()
      .then((p) => vivo && setPersonas(p.filter((x) => x.id !== de)))
      .catch(() => {
        if (!vivo) return;
        avisar({ titulo: t("errors.error") });
        onCerrar();
      });

    return () => {
      vivo = false;
    };
    // Solo al abrir: el panel se monta de nuevo para cada tarea.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enviar = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const a = String(new FormData(evento.currentTarget).get("persona") ?? "");
    const nombre = personas?.find((p) => p.id === a)?.nombre ?? "";

    transicion(async () => {
      const r = await reasignarTarea(tareaId, de, a).catch(() => ({ ok: false, error: "error" as const }));

      avisar({ titulo: r.ok ? t("reassign.done", { nombre }) : t(`errors.${r.error ?? "error"}`) });
      // Un fallo de red o un dato mal puesto deja el panel abierto para reintentar.
      if (r.ok || r.error === "ya_cambio") {
        onCerrar();
        router.refresh();
      }
    });
  };

  return (
    <SidePanelForm
      open
      onOpenChange={(abierto) => !abierto && onCerrar()}
      icon={UserPlus}
      title={t("reassign.title")}
      description={item.titulo}
      submitLabel={t("reassign.save")}
      pending={pendiente || personas === null}
      onSubmit={enviar}
    >
      <div className="space-y-1.5">
        <Label htmlFor="reasignar-persona">{t("reassign.person")}</Label>
        {/* La clave remonta el campo al llegar la gente: así el valor vacío inicial vuelve a ser el elegido. */}
        <select key={personas ? "lista" : "cargando"} id="reasignar-persona" name="persona" required defaultValue="" disabled={!personas} className="campo w-full">
          <option value="" disabled>{personas ? t("reassign.choose") : t("reassign.loading")}</option>
          {personas?.map((p) => (
            <option key={p.id} value={p.id}>{p.nombre}</option>
          ))}
        </select>
      </div>
    </SidePanelForm>
  );
}
