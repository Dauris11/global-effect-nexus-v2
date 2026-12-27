"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { AlertCircle, ListPlus, Save } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { anotarEstudiantes } from "@/server/habitudes/precalificacion-acciones";

import { CamposClase, type VisitaDeOrigen } from "./campos-clase";

/** La lista de la clase, un nombre por línea. El récord se sube después, en cada estudiante. */
export function AnotarEstudiantes({ liceos, visita }: { liceos: readonly { id: string; nombre: string }[]; visita: VisitaDeOrigen | null }) {
  const t = useTranslations("precalificacion");
  const avisar = useToast();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, guardar] = useTransition();

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
        <ListPlus aria-hidden />
        {t("anotar.abrir")}
      </Button>
      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t("anotar.titulo")}
        icon={ListPlus}
        submitLabel={t("anotar.guardar")}
        submitIcon={<Save aria-hidden />}
        pending={guardando}
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(e.currentTarget);

          setError(null);
          guardar(async () => {
            const r = await anotarEstudiantes(datos).catch(() => ({ estado: "error" }) as const);

            if (r.estado !== "ok") return setError(t(`errores.${r.estado === "invalido" ? "sin_nombres" : r.estado}`));
            setAbierto(false);
            avisar({ titulo: [t("anotar.hecho", { n: r.cuantos }), r.repetidos > 0 && t("anotar.repetidos", { n: r.repetidos })].filter(Boolean).join(" ") });
            router.refresh();
          });
        }}
      >
        <CamposClase prefijo="anotar" liceos={liceos} visita={visita} />
        <div className="space-y-1.5">
          <Label htmlFor="anotar-nombres">{t("anotar.nombres")}</Label>
          <Textarea id="anotar-nombres" name="nombres" rows={8} required aria-describedby="anotar-ayuda" />
          <p id="anotar-ayuda" className="text-meta">{t("anotar.ayuda")}</p>
        </div>
        {error && (
          <p role="alert" className={ALERTA_RIESGO.contenedor}>
            <AlertCircle aria-hidden className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>{error}</span>
          </p>
        )}
      </SidePanelForm>
    </>
  );
}
