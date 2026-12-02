"use client";

import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { cn } from "@/lib/utils";

/**
 * Tarjeta de una sección de Nómina > Configuración: título con su ayuda en
 * tooltip (sin subtítulos en la tarjeta), acciones a la derecha y el cuerpo.
 */
export function SeccionConfig({
  titulo,
  ayuda,
  etiquetaAyuda,
  acciones,
  children,
  className,
}: {
  titulo: string;
  ayuda: string | string[];
  etiquetaAyuda: string;
  acciones?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-card border border-linea bg-card shadow-card", className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-linea px-5 py-4">
        <h2 className="text-section inline-flex items-center gap-1.5 font-semibold text-tinta">
          {titulo}
          <TooltipAyuda texto={ayuda} etiqueta={etiquetaAyuda} />
        </h2>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** Input numérico de la configuración: alineado a la derecha y en cifras tabulares. */
export const CLASE_INPUT_CIFRA = "h-9 text-right font-mono text-sm tabular-nums";
