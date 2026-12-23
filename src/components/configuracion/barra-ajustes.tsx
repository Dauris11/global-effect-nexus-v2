"use client";

import {
  Activity,
  Cpu,
  CreditCard,
  KeyRound,
  Landmark,
  LayoutGrid,
  Megaphone,
  Palette,
  ScrollText,
  SlidersHorizontal,
  User,
  UserCog,
  Wrench,
  type LucideIcon,
} from "@/components/ui/icon";

import { useActivaALaVista } from "@/components/layout/usar-activa-a-la-vista";
import { Link, usePathname } from "@/i18n/navigation";
import type { ClaveAjuste } from "@/lib/configuracion";
import { cn } from "@/lib/utils";

import { Paginado } from "@/components/app/paginado";
const ICONO: Record<ClaveAjuste, LucideIcon> = {
  general: LayoutGrid,
  staff: UserCog,
  permissions: KeyRound,
  parameters: SlidersHorizontal,
  landing: Megaphone,
  ia: Cpu,
  accountingSettings: Landmark,
  services: CreditCard,
  activity: Activity,
  audit: ScrollText,
  dev: Wrench,
  profile: User,
  appearance: Palette,
};

/**
 * Menú lateral de la configuración: cada ajuste a un toque, sin pasar por un
 * índice de tarjetas. En el móvil no cabe una columna, así que se convierte en
 * una tira que se desliza en horizontal, como las pestañas de una app.
 *
 * Las etiquetas llegan traducidas del servidor: así el espacio `settings`
 * entero no viaja al navegador por once palabras.
 */
export function BarraAjustes({
  titulo,
  ajustes,
}: {
  titulo: string;
  ajustes: readonly { clave: ClaveAjuste; href: string; etiqueta: string }[];
}) {
  const ruta = usePathname();
  const lista = useActivaALaVista<HTMLUListElement>("[aria-current=page]", ruta);

  return (
    <nav aria-label={titulo} className="md:sticky md:top-20 md:self-start">
      <p className="texto-meta mb-2 hidden px-2.5 text-xs font-semibold md:block">{titulo}</p>
      <ul ref={lista} className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-col md:overflow-visible md:pb-0">
        <Paginado como="item">{ajustes.map(({ clave, href, etiqueta }) => {
          const Icono = ICONO[clave];
          const activo =
            href === "/configuracion" ? ruta === href : ruta === href || ruta.startsWith(`${href}/`);

          return (
            <li key={clave} className="shrink-0">
              <Link
                href={href}
                aria-current={activo ? "page" : undefined}
                className={cn(
                  "group flex min-h-10 items-center gap-2.5 rounded-control px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150",
                  "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
                  activo
                    ? "bg-marca-50 font-semibold text-marca-700"
                    : "text-tinta-2 hover:bg-muted hover:text-tinta",
                )}
              >
                <Icono
                  className={cn(
                    "size-4 shrink-0 transition-transform duration-150 group-hover:scale-110 motion-reduce:transform-none",
                    activo && "text-marca-700",
                  )}
                  aria-hidden
                />
                {etiqueta}
              </Link>
            </li>
          );
        })}</Paginado>
      </ul>
    </nav>
  );
}
