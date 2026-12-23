"use client";

import { useActivaALaVista } from "@/components/layout/usar-activa-a-la-vista";
import { Link, usePathname } from "@/i18n/navigation";
import { SECCIONES_REPORTES, type ClaveReporte } from "@/lib/reportes";
import { cn } from "@/lib/utils";

/**
 * Menú lateral interno de Reportes (ronda 4): el único nivel de navegación de la sección. En el móvil es una
 * tira horizontal, como el de Ajustes. Llegan solo las claves que la persona puede abrir, con su etiqueta ya
 * traducida; el icono y la ruta salen del registro (`src/lib/reportes.ts`).
 */
export function MenuReportes({ titulo, secciones }: { titulo: string; secciones: readonly { clave: ClaveReporte; etiqueta: string }[] }) {
  const ruta = usePathname();
  const lista = useActivaALaVista<HTMLUListElement>("[aria-current=page]", ruta);

  return (
    <nav aria-label={titulo} className="md:sticky md:top-20 md:self-start">
      <p className="text-meta mb-2 hidden px-2.5 font-semibold md:block">{titulo}</p>
      <ul ref={lista} className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-col md:overflow-visible md:pb-0">
        {secciones.map(({ clave, etiqueta }) => {
          const seccion = SECCIONES_REPORTES.find((s) => s.clave === clave)!;
          const Icono = seccion.icono;
          const activo = ruta === seccion.href || ruta.startsWith(`${seccion.href}/`);

          return (
            <li key={clave} className="shrink-0">
              <Link
                href={seccion.href}
                aria-current={activo ? "page" : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  seccion.padre && "md:pl-8",
                  activo ? "bg-marca-50 font-semibold text-marca-700" : "text-tinta-2 hover:bg-muted hover:text-tinta",
                )}
              >
                <Icono className={cn("size-4 shrink-0", activo && "text-marca-500")} aria-hidden />
                {etiqueta}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
