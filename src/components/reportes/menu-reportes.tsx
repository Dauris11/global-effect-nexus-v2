"use client";

import { CLASES_LISTA_PESTANAS, CLASES_PESTANA } from "@/components/ui/tabs-clases";
import { useActivaALaVista } from "@/components/layout/usar-activa-a-la-vista";
import { Link, usePathname } from "@/i18n/navigation";
import { ICONO_GRUPO, seccionReporte, type ClaveReporte, type GrupoReporte } from "@/lib/reportes";
import { cn } from "@/lib/utils";

/** Solo lo que la persona puede abrir, con su etiqueta ya traducida; el icono y la ruta salen de `src/lib/reportes.ts`. */
export type GrupoDelMenu = { grupo: GrupoReporte; etiqueta: string; secciones: readonly { clave: ClaveReporte; etiqueta: string }[] };

const enRuta = (ruta: string, href: string) => ruta === href || ruta.startsWith(`${href}/`);

/** Menú lateral interno de Reportes: los grupos. En el móvil es una tira horizontal, como el de Ajustes. */
export function MenuReportes({ titulo, grupos }: { titulo: string; grupos: readonly GrupoDelMenu[] }) {
  const ruta = usePathname();
  const lista = useActivaALaVista<HTMLUListElement>("[data-activo]", ruta);

  return (
    <nav aria-label={titulo} className="md:sticky md:top-20 md:self-start">
      <p className="text-meta mb-2 hidden px-2.5 font-semibold md:block">{titulo}</p>
      <ul ref={lista} className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-col md:overflow-visible md:pb-0">
        {grupos.map(({ grupo, etiqueta, secciones }) => {
          const Icono = ICONO_GRUPO[grupo];
          const activo = secciones.some((s) => enRuta(ruta, seccionReporte(s.clave).href));

          return (
            <li key={grupo} className="shrink-0">
              <Link
                href={seccionReporte(secciones[0].clave).href}
                // La página exacta la marca la pestaña; el grupo dice dónde se está.
                aria-current={activo ? (secciones.length > 1 ? "true" : "page") : undefined}
                data-activo={activo || undefined}
                className={cn(
                  "flex min-h-10 items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 pointer-coarse:min-h-11",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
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

/** Los reportes del grupo abierto, uno por pestaña y cada uno con su URL de siempre. Con uno solo no hay nada que elegir. */
export function PestanasReporte({ titulo, grupos }: { titulo: string; grupos: readonly GrupoDelMenu[] }) {
  const ruta = usePathname();
  const abierto = grupos.find((g) => g.secciones.some((s) => enRuta(ruta, seccionReporte(s.clave).href)));
  const tira = useActivaALaVista<HTMLElement>("[aria-current=page]", ruta);

  if (!abierto || abierto.secciones.length < 2) return null;

  return (
    <nav ref={tira} aria-label={`${titulo}: ${abierto.etiqueta}`} className={cn(CLASES_LISTA_PESTANAS, "no-imprimir mb-5")}>
      {abierto.secciones.map(({ clave, etiqueta }) => {
        const activa = enRuta(ruta, seccionReporte(clave).href);

        return (
          <Link key={clave} href={seccionReporte(clave).href} aria-current={activa ? "page" : undefined} data-state={activa ? "active" : "inactive"} className={CLASES_PESTANA}>
            {etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}
