"use client";

import { useSearchParams } from "next/navigation";

import { ChevronLeft, ChevronRight } from "@/components/ui/icon";
import { usePathname, useRouter } from "@/i18n/navigation";
import { leerPeriodo, moverPeriodo, TIPOS_PERIODO, type TipoPeriodo } from "@/lib/periodo-reporte";
import { cn } from "@/lib/utils";

/**
 * Filtro de período de los reportes: día, semana, mes o año, con la fecha y flechas para ir al
 * anterior o al siguiente. Escribe `?periodo=&fecha=` en la URL al momento (filtro en vivo, sin
 * «Aplicar»), así un reporte filtrado se puede compartir con su enlace.
 */
/** Los textos llegan del servidor: el espacio `reports` no viaja al navegador. */
export type TextosPeriodo = Record<TipoPeriodo | "anterior" | "siguiente" | "fecha", string>;

export function FiltroPeriodo({ hoy, etiqueta, textos }: { hoy: string; etiqueta: string; textos: TextosPeriodo }) {
  const t = (clave: keyof TextosPeriodo) => textos[clave];
  const router = useRouter();
  const ruta = usePathname();
  const parametros = useSearchParams();
  const periodo = leerPeriodo({ periodo: parametros.get("periodo") ?? undefined, fecha: parametros.get("fecha") ?? undefined }, hoy);

  const ir = (cambios: { periodo?: TipoPeriodo; fecha?: string }) => {
    const nuevos = new URLSearchParams(parametros.toString());

    if (cambios.periodo) nuevos.set("periodo", cambios.periodo);
    if (cambios.fecha) nuevos.set("fecha", cambios.fecha);
    router.replace(`${ruta}?${nuevos}`, { scroll: false });
  };

  const flecha = "inline-flex size-9 items-center justify-center rounded-control border border-linea-fuerte text-tinta-2 hover:bg-muted hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

  return (
    <div role="group" aria-label={etiqueta} className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1">
        {TIPOS_PERIODO.map((tipo) => (
          <button
            key={tipo}
            type="button"
            aria-pressed={periodo.tipo === tipo}
            onClick={() => ir({ periodo: tipo })}
            className={cn(
              "text-label h-[30px] rounded-full border px-3 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              periodo.tipo === tipo ? "border-tinta bg-tinta text-background" : "border-linea text-tinta-2 hover:text-tinta",
            )}
          >
            {t(tipo)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={flecha} aria-label={t("anterior")} onClick={() => ir({ fecha: moverPeriodo(periodo, -1) })}>
          <ChevronLeft className="size-4" />
        </button>
        <input
          type="date"
          aria-label={t("fecha")}
          value={periodo.ancla}
          onChange={(e) => e.target.value && ir({ fecha: e.target.value })}
          className="h-9 rounded-control border border-linea-fuerte bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
        <button type="button" className={flecha} aria-label={t("siguiente")} onClick={() => ir({ fecha: moverPeriodo(periodo, 1) })}>
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
