"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { SidePanelForm } from "@/components/app/side-panel-form";
import { useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Home, Pencil, Save } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { NIVELES_ENTREVISTA, nombreNivel, type NivelEntrevista } from "@/lib/reclutamiento";
import { cn } from "@/lib/utils";
import { cambiarNivelAction } from "@/server/habitudes/reclutamiento-acciones";
import type { NivelDeReclutado } from "@/server/habitudes/reclutamiento";

/**
 * El nivel y por qué. Sin nada marcado de antemano: lo decide quien entrevistó. Solo el más crítico lleva ejemplos,
 * que son los que dio la Fundación; los otros dos no tienen criterio todavía y aquí no se inventa.
 */
export function CamposNivel({
  nivel,
  alCambiarNivel,
  motivo,
  alCambiarMotivo,
  falta,
}: {
  nivel: NivelEntrevista | null;
  alCambiarNivel: (n: NivelEntrevista) => void;
  motivo: string;
  alCambiarMotivo: (m: string) => void;
  falta: boolean;
}) {
  const t = useTranslations("habitudes.recruitment.nivel");

  return (
    <div className="space-y-4">
      <fieldset aria-describedby="nivel-guia">
        <legend className="text-label mb-1.5 font-medium text-tinta">{t("elige")}</legend>
        <div className="flex flex-wrap gap-2">
          {NIVELES_ENTREVISTA.map((n) => (
            <label
              key={n}
              className={cn(
                "flex h-10 min-w-16 cursor-pointer items-center justify-center rounded-full border px-4 text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-ring",
                nivel === n ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-campo bg-campo text-tinta-2 hover:bg-muted",
              )}
            >
              <input type="radio" name="nivel" value={n} checked={nivel === n} onChange={() => alCambiarNivel(n)} className="sr-only" />
              {t("nombre", nombreNivel(n))}
            </label>
          ))}
        </div>
        <p id="nivel-guia" className="text-meta mt-2">{t("guia", { nivel: nombreNivel(NIVELES_ENTREVISTA[0]).nivel })}</p>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="nivel-motivo">{t("porque")}</Label>
        <Textarea id="nivel-motivo" rows={3} maxLength={1000} value={motivo} onChange={(e) => alCambiarMotivo(e.target.value)} />
      </div>
      {falta && (!nivel || !motivo.trim()) && (
        <p role="alert" className="text-xs font-medium text-tinta">{t("falta")}</p>
      )}
    </div>
  );
}

/** El nivel en la ficha. No se imprime: lo impreso se le entrega al joven. */
export function NivelReclutado({ id, valor, editable }: { id: string; valor: NivelDeReclutado | null; editable: boolean }) {
  const t = useTranslations("habitudes.recruitment");
  const router = useRouter();
  const avisar = useToast();
  const [abierto, setAbierto] = useState(false);
  const [nivel, setNivel] = useState<NivelEntrevista | null>(valor?.nivel ?? null);
  const [motivo, setMotivo] = useState(valor?.motivo ?? "");
  const [falta, setFalta] = useState(false);
  const [guardando, guardar] = useTransition();

  return (
    <section className="flex flex-wrap items-start gap-3 rounded-card border border-linea bg-card p-4 shadow-card print:hidden sm:p-5">
      <Home aria-hidden className="mt-0.5 size-5 shrink-0 text-tinta-2" />
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="text-label font-semibold">{valor ? t("nivel.titulo", { nivel: t("nivel.nombre", nombreNivel(valor.nivel)) }) : t("nivel.sin")}</h2>
        {valor && <p className="text-body mt-1 whitespace-pre-wrap">{valor.motivo}</p>}
        {valor && <p className="text-meta mt-1">{[valor.por, valor.fecha].filter(Boolean).join(" · ")}</p>}
      </div>
      {editable && (
        <Button type="button" variant="outline" size="sm" onClick={() => setAbierto(true)}>
          <Pencil aria-hidden />
          {t(valor ? "nivel.cambiar" : "nivel.poner")}
        </Button>
      )}
      <SidePanelForm
        open={abierto}
        onOpenChange={setAbierto}
        title={t(valor ? "nivel.cambiar" : "nivel.poner")}
        icon={Home}
        submitLabel={t("nivel.guardar")}
        submitIcon={<Save aria-hidden />}
        pending={guardando}
        onSubmit={(e) => {
          e.preventDefault();
          if (!nivel || !motivo.trim()) return setFalta(true);
          guardar(async () => {
            const r = await cambiarNivelAction(id, nivel, motivo).catch(() => ({ estado: "error" }) as const);

            avisar({ titulo: t(r.estado === "ok" ? "nivel.guardado" : `errors.${r.estado === "inicial" ? "error" : r.estado}`) });
            if (r.estado !== "ok") return;
            setAbierto(false);
            router.refresh();
          });
        }}
      >
        <CamposNivel nivel={nivel} alCambiarNivel={setNivel} motivo={motivo} alCambiarMotivo={setMotivo} falta={falta} />
      </SidePanelForm>
    </section>
  );
}
