"use client";

import { useState } from "react";
import { FileArchive, FileImage, FileText, FileType2, PenLine, Upload, Layers } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { GRUPOS_POR_DEFECTO, gruposDeFormatos, type GrupoFormato, type ModoEntrega } from "@/lib/tareas-entrega";
import { cn } from "@/lib/utils";

const ICONO_MODO = { texto: PenLine, archivo: Upload, ambos: Layers } as const;
const ICONO_GRUPO: Record<GrupoFormato, typeof FileText> = { pdf: FileText, imagen: FileImage, word: FileType2, zip: FileArchive };

/**
 * Cómo se entrega la tarea (escrita, archivos o las dos) y, si lleva archivo, qué formatos. Escribe los campos
 * `modo_entrega` y `formato` (uno por grupo marcado) que leen `publicarTarea` y `publicarTareaMateria`.
 * Lo usan el panel de la clase y los dos formularios de Académico, para que los tres ofrezcan lo mismo.
 */
export function OpcionesEntrega({ modoInicial = "texto", formatosIniciales }: { modoInicial?: ModoEntrega; formatosIniciales?: readonly string[] }) {
  const t = useTranslations("tareaEntrega");
  const [modo, setModo] = useState<ModoEntrega>(modoInicial);
  const [grupos, setGrupos] = useState<GrupoFormato[]>(formatosIniciales ? gruposDeFormatos(formatosIniciales) : [...GRUPOS_POR_DEFECTO]);

  const alternar = (g: GrupoFormato) =>
    setGrupos((actual) => (actual.includes(g) ? (actual.length > 1 ? actual.filter((x) => x !== g) : actual) : [...actual, g]));

  return (
    <fieldset className="space-y-3">
      <legend className="text-label mb-2 font-semibold">{t("modeLabel")}</legend>
      <input type="hidden" name="modo_entrega" value={modo} />
      <div role="radiogroup" aria-label={t("modeLabel")} className="grid gap-2 sm:grid-cols-3">
        {(["texto", "archivo", "ambos"] as const).map((m) => {
          const Icono = ICONO_MODO[m];
          const activo = modo === m;

          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => setModo(m)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-control border px-3 py-2 text-left transicion-control",
                activo ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta hover:bg-muted",
              )}
            >
              <Icono aria-hidden className="size-4 shrink-0" />
              <span className="text-label">{t(`modes.${m}`)}</span>
            </button>
          );
        })}
      </div>

      {modo !== "texto" && (
        <div className="space-y-2">
          <p className="text-label">{t("formatsLabel")}</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ICONO_GRUPO) as GrupoFormato[]).map((g) => {
              const Icono = ICONO_GRUPO[g];
              const activo = grupos.includes(g);

              return (
                <label
                  key={g}
                  className={cn(
                    "flex h-[30px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm transicion-control has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    activo ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta-2 hover:bg-muted",
                  )}
                >
                  <input type="checkbox" name="formato" value={g} checked={activo} onChange={() => alternar(g)} className="sr-only" />
                  <Icono aria-hidden className="size-4" />
                  {t(`groups.${g}`)}
                </label>
              );
            })}
          </div>
          <p className="text-meta">{t("formatsHint")}</p>
        </div>
      )}
    </fieldset>
  );
}
