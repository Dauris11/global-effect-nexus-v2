"use client";

import { clasesDeClave } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

/**
 * Estructura de un formulario largo en secciones con título.
 *
 * Antes cada persona elegía entre «normal» y «guiado» (un paso a la vez). Se quitó el
 * modo guiado en todo el portal (docs/ux-rules.md §7: un solo formulario, sin toggles):
 * los dos modos duplicaban la validación y la prueba. Los componentes se conservan con la
 * misma firma para que las ~40 pantallas que los usan no cambien: ahora `FormularioGuiado`
 * solo agrupa, `PasoFormulario` es una sección con título y `AccionesFormulario` deja los
 * botones tal cual. Un formulario nuevo debería usar `SidePanelForm` (lo obligatorio a la
 * vista y lo demás en «Más detalles»).
 */
export function FormularioGuiado({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("space-y-5", className)}>{children}</div>;
}

/**
 * Sección de un formulario largo (dic 2026, estilo cálido): tarjeta suave con una barra y un punto
 * en el tono de la sección, fijo según su título. Separa los bloques sin cajas grises y ayuda a
 * ubicarse en un expediente de muchas secciones.
 */
export function PasoFormulario({ titulo, children, className }: { titulo: string; children: React.ReactNode; className?: string }) {
  const color = clasesDeClave(titulo);

  return (
    <section aria-label={titulo} className={cn("space-y-4 rounded-card border border-linea bg-card p-4 sm:p-5", className)}>
      <h3 className="flex items-center gap-2.5 text-[15px] font-bold text-tinta">
        <span aria-hidden className={cn("h-5 w-1.5 rounded-full", color.solido)} />
        {titulo}
      </h3>
      {children}
    </section>
  );
}

export function AccionesFormulario({ children }: { children: React.ReactNode; className?: string }) {
  return <>{children}</>;
}
