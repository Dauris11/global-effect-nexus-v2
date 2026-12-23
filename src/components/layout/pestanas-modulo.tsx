"use client";

import { useEffect, useRef } from "react";

import { ChevronRight } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { usePermisos, useRol, useRutasOcultas } from "@/components/layout/proveedor-permisos";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link, usePathname } from "@/i18n/navigation";
import { accesoDeHref } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { ICONO_DE_PESTANA, ICONO_PESTANA_POR_DEFECTO, pestanaActiva } from "@/lib/nav-modulos";
import { tienePermiso, type Permiso } from "@/lib/rbac";

/** La pestaña (y su módulo) de la ruta actual, con los permisos de quien mira. */
function useModuloActual() {
  const ruta = usePathname();
  const rol = useRol();
  const permisos = usePermisos();
  const ocultas = useRutasOcultas();

  if (!rol) return { ruta, activa: null };
  const puede = (permiso: Permiso) => (permisos ? permisos.has(permiso) : tienePermiso(rol, permiso));

  return { ruta, activa: pestanaActiva(rol, ruta, { acceso: accesoDeHref, puede, ocultas }) };
}

/**
 * Las pestañas del módulo, debajo del encabezado (docs/ux-rules.md): son las pantallas de siempre, así que
 * cada pestaña es un enlace a su ruta y la activa sale de la URL. Solo aparecen en las pantallas de primer
 * nivel del módulo (no en un detalle, que lleva su migaja de pan) y si el módulo tiene más de una pestaña
 * visible para esta persona.
 */
export function PestanasModulo() {
  const t = useTranslations("nav");
  const { activa } = useModuloActual();
  const lista = useRef<HTMLDivElement>(null);
  const abierta = activa?.pestana.href;

  // En el teléfono la fila se desplaza: sin esto, la pestaña abierta podía quedar fuera de la vista. Se mueve solo la
  // fila (`scrollIntoView` movería también la página).
  useEffect(() => {
    const fila = lista.current;
    const actual = fila?.querySelector<HTMLElement>("[data-state=active]");

    if (fila && actual) fila.scrollLeft += actual.getBoundingClientRect().left - fila.getBoundingClientRect().left - (fila.clientWidth - actual.clientWidth) / 2;
  }, [abierta]);

  if (!activa || !activa.exacta || activa.modulo.pestanasVisibles.length < 2) return null;
  // Ajustes ya tiene su propio menú lateral (`barra-ajustes`): repetirlo en pestañas era navegación doble.
  if (activa.modulo.id === "configuracion") return null;

  // Pestañas con `grupo` se juntan en una (la primera visible del grupo es su destino) y, con el grupo activo,
  // sus pantallas van en una fila secundaria.
  type Entrada = { clave: string; etiqueta: string; href: string; icono: string; hijas: typeof activa.modulo.pestanasVisibles };
  const entradas: Entrada[] = [];
  for (const pest of activa.modulo.pestanasVisibles) {
    const ultima = entradas.at(-1);
    if (pest.grupo && ultima?.clave === `grupo:${pest.grupo}`) ultima.hijas.push(pest);
    else
      entradas.push({
        clave: pest.grupo ? `grupo:${pest.grupo}` : pest.href,
        etiqueta: pest.grupo ? `tabGroup.${pest.grupo}` : `tab.${pest.etiqueta}`,
        href: pest.href,
        icono: pest.etiqueta,
        hijas: [pest],
      });
  }
  const activaEntrada = entradas.find((e) => e.hijas.some((h) => h.href === activa.pestana.href)) ?? entradas[0];

  return (
    <div className="space-y-3">
      <Tabs value={activaEntrada.clave} className="gap-0">
        <TabsList ref={lista} aria-label={t(`m.${activa.modulo.etiqueta}`)}>
          {entradas.map((e) => {
            const Icono = ICONO_DE_PESTANA[e.icono] ?? ICONO_PESTANA_POR_DEFECTO;

            return (
              <TabsTrigger key={e.clave} value={e.clave} asChild>
                <Link href={e.href}>
                  <Icono aria-hidden />
                  {t(e.etiqueta as never)}
                </Link>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
      {activaEntrada.hijas.length > 1 && (
        <nav aria-label={t(activaEntrada.etiqueta as never)} className="flex flex-wrap gap-2">
          {activaEntrada.hijas.map((h) => {
            const actual = h.href === activa.pestana.href;
            return (
              <Link
                key={h.href}
                href={h.href}
                aria-current={actual ? "page" : undefined}
                className={cn(
                  // El mismo chip de `FilterBar`.
                  "inline-flex h-[30px] shrink-0 items-center rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  actual ? "border-primary bg-primary text-primary-foreground" : "border-linea-fuerte bg-background text-tinta-2 hover:border-tinta hover:text-tinta",
                )}
              >
                {t(`tab.${h.etiqueta}` as never)}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}

/**
 * El título de la página es el nombre del MÓDULO (ux-rules §12): las pestañas van debajo y llevan el nombre de
 * la pantalla, así que título y pestaña activa nunca dicen lo mismo. Vale igual para un módulo de una sola
 * pestaña. En un detalle, en `/inicio` o fuera del menú queda lo que la página pidió.
 */
export function TituloPagina({ className, children }: { className?: string; children: React.ReactNode }) {
  const t = useTranslations("nav");
  const { ruta, activa } = useModuloActual();
  const propio = activa && activa.exacta && ruta !== "/inicio";
  const texto = propio ? t(`m.${activa.modulo.etiqueta}`) : null;
  // El icono del módulo junto al H1 (ronda 4): el mismo del sidebar (`MODULOS` de nav-modulos, fuente única), a
  // 20 px en una caja neutra de 36, para que cada pantalla diga de qué módulo es. En `/inicio` no va.
  const Icono = activa && ruta !== "/inicio" ? activa.modulo.icono : null;

  if (!Icono) return <h1 className={className}>{texto ?? children}</h1>;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-control border border-linea bg-card text-tinta-2">
        <Icono className="size-5" />
      </span>
      <h1 className={cn("min-w-0", className)}>{texto ?? children}</h1>
    </div>
  );
}

/**
 * Migas SOLO en un detalle (3.er nivel): «Estudiantes › Patrocinadores › Carlos Almánzar». En una pantalla de
 * primer nivel no hay (ux-rules §10). El último nivel es SIEMPRE el nombre real de lo que se ve (`actual`, el
 * título de la página), nunca «Detalle» (ronda 4); si la página no da un texto, no se pinta ese nivel. La
 * pestaña intermedia aparece cuando no es la de entrada del módulo, para poder volver a la lista exacta.
 */
export function MigasDeDetalle({ actual }: { actual?: React.ReactNode }) {
  const t = useTranslations("nav");
  const { activa } = useModuloActual();

  if (!activa || activa.exacta) return null;

  const niveles: { etiqueta: string; href: string }[] = [{ etiqueta: t(`m.${activa.modulo.etiqueta}`), href: activa.modulo.href }];

  if (activa.pestana.href !== activa.modulo.href) niveles.push({ etiqueta: t(`tab.${activa.pestana.etiqueta}`), href: activa.pestana.href });

  const tieneActual = typeof actual === "string" || typeof actual === "number";

  return (
    <nav aria-label={t("breadcrumbLabel")}>
      <ol className="text-meta flex flex-wrap items-center gap-1">
        {niveles.map((n, i) => (
          <li key={n.href} className="flex items-center gap-1">
            <Link href={n.href} className="hover:text-tinta hover:underline">
              {n.etiqueta}
            </Link>
            {(tieneActual || i < niveles.length - 1) && <ChevronRight aria-hidden className="size-4" />}
          </li>
        ))}
        {tieneActual && (
          <li aria-current="page" className="max-w-[40ch] truncate text-tinta">
            {actual}
          </li>
        )}
      </ol>
    </nav>
  );
}
