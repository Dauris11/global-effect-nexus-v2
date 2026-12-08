"use client";

import { useState } from "react";
import { CalendarRange, History, Layers } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { HistorialAcademico } from "@/components/academico/historial-academico";
import { SeccionDesplegable } from "@/components/expedientes/detalle/seccion-desplegable";
import { ChipFiltro } from "@/components/ui/chip-filtro";
import { FilaChips } from "@/components/ui/fila-chips";
import type { PeriodoDelHistorial } from "@/lib/historial-academico";

/**
 * Historial académico del expediente con filtro por cuatrimestre.
 *
 * Es de cliente por dos razones: la pestaña Académica se pinta en el servidor y no
 * puede pasarle el icono (un componente) a `SeccionDesplegable`, que es de cliente;
 * y las pestañas del expediente no recargan la ficha, así que el filtro vive en el
 * estado y no en la URL (en el portal del estudiante sí va en la URL).
 */
export function HistorialPorCuatrimestre({
  periodos,
  abiertoInicial,
}: {
  periodos: PeriodoDelHistorial[];
  abiertoInicial: boolean;
}) {
  const t = useTranslations("historialNotas");
  const [elegido, setElegido] = useState<string | null>(null);
  const visibles = elegido ? periodos.filter((p) => p.clave === elegido) : periodos;

  return (
    <SeccionDesplegable titulo={t("expediente.historyTitle")} icono={History} abiertoInicial={abiertoInicial}>
      <div className="space-y-4">
        {periodos.length > 1 && (
          <FilaChips etiqueta={t("expediente.filterTerm")}>
            <ChipFiltro icono={Layers} etiqueta={t("expediente.allTerms")} activo={elegido === null} onClick={() => setElegido(null)} />
            {periodos.map((p) => (
              <ChipFiltro
                key={p.clave}
                icono={CalendarRange}
                etiqueta={p.clave}
                activo={p.clave === elegido}
                onClick={() => setElegido(p.clave)}
              />
            ))}
          </FilaChips>
        )}
        <HistorialAcademico periodos={visibles} />
      </div>
    </SeccionDesplegable>
  );
}
