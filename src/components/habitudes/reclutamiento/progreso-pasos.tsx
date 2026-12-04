"use client";

import { Check } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { PASOS_RECLUTAMIENTO } from "@/lib/reclutamiento";
import { cn } from "@/lib/utils";

/**
 * Los seis pasos con su icono. En el celular solo caben los círculos (6 × 44 px) y debajo va
 * «Paso 2 de 6 · Historia y motivación»; desde sm cada paso lleva su nombre.
 */
export function ProgresoPasos({ paso, alcanzado, alIr }: { paso: number; alcanzado: number; alIr: (n: number) => void }) {
  const t = useTranslations("habitudes.recruitment");
  const actual = PASOS_RECLUTAMIENTO[paso];

  return (
    <nav aria-label={t("stepsLabel")} className="space-y-2">
      <ol className="flex items-start justify-between gap-1">
        {PASOS_RECLUTAMIENTO.map((p, i) => {
          const Icono = p.icono;
          const hecho = i < paso;
          const activo = i === paso;
          const disponible = i <= alcanzado;

          return (
            <li key={p.clave} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => alIr(i)}
                disabled={!disponible}
                aria-current={activo ? "step" : undefined}
                aria-label={t("stepOfNamed", { n: i + 1, total: PASOS_RECLUTAMIENTO.length, name: t(`steps.${p.clave}`) })}
                className={cn(
                  "flex size-11 items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  activo && "border-(--btn-primary-bg) bg-(--btn-primary-bg) text-(--btn-primary-fg)",
                  hecho && !activo && "border-tinta bg-tinta text-background",
                  !hecho && !activo && "border-linea-fuerte bg-background text-tinta-3",
                  disponible && !activo && "hover:border-tinta",
                )}
              >
                {hecho ? <Check aria-hidden className="size-5" /> : <Icono aria-hidden className="size-5" />}
              </button>
              <span className={cn("text-meta hidden text-center leading-tight sm:block", activo ? "font-semibold text-tinta" : "text-tinta-2")}>
                {t(`steps.${p.clave}`)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-label text-center sm:hidden">
        <span className="tabular-nums">{t("stepOf", { n: paso + 1, total: PASOS_RECLUTAMIENTO.length })}</span>
        {" · "}
        <span className="font-semibold">{t(`steps.${actual.clave}`)}</span>
      </p>
    </nav>
  );
}
