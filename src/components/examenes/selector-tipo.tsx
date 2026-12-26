"use client";

import { useTranslations } from "next-intl";

import { ICONO_TIPO } from "@/components/examenes/respuesta-vista";
import { TIPOS_PREGUNTA, type TipoPregunta } from "@/lib/examenes";
import { cn } from "@/lib/utils";

/**
 * Los tipos de pregunta, todos a la vista. Con `valor` es una elección (crear el examen, el editor); sin él,
 * cada tipo es un botón que agrega una pregunta. Va aparte porque el docente no encontraba los tipos: solo
 * existían dentro del editor, después de crear el examen.
 */
export function SelectorTipo({ valor, onElegir }: { valor?: TipoPregunta; onElegir: (tipo: TipoPregunta) => void }) {
  const t = useTranslations("examenes.types");
  const eleccion = valor !== undefined;

  return (
    <div role={eleccion ? "radiogroup" : "group"} aria-label={t("label")} className="grid gap-2 sm:grid-cols-2">
      {TIPOS_PREGUNTA.map((k) => {
        const Icono = ICONO_TIPO[k];
        const activo = valor === k;

        return (
          <button
            key={k}
            type="button"
            {...(eleccion ? { role: "radio", "aria-checked": activo } : {})}
            onClick={() => onElegir(k)}
            className={cn(
              "text-label flex min-h-11 items-center gap-2 rounded-control border px-3 py-2 text-left font-medium transition-colors disabled:opacity-60",
              activo ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta hover:bg-muted",
            )}
          >
            <Icono aria-hidden className="size-4 shrink-0" />
            {t(k)}
          </button>
        );
      })}
    </div>
  );
}
