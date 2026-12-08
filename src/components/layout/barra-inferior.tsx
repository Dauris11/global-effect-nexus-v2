"use client";

import { useState } from "react";
import { Zap } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CajonAccionesRapidas } from "@/components/layout/cajon-acciones-rapidas";
import { usePermisos } from "@/components/layout/proveedor-permisos";
import { Link, usePathname } from "@/i18n/navigation";
import { esRutaActiva, pestanasMoviles, type PestanaMovil } from "@/lib/nav";
import { MODULOS } from "@/lib/nav-modulos";
import type { Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";

/**
 * Pestañas fijas abajo, solo en el móvil (docs/09-sistema-visual.md §3).
 *
 * Ofrece una experiencia completamente nativa en teléfonos móviles:
 * - 4 destinos clave + botón central táctil de acciones rápidas elevadas (Zap).
 * - Menú "Más" como hoja lateral completa.
 * - Soporte de áreas seguras (safe-area-inset-bottom) para iPhones modernos.
 */
type Insignias = { vencidos?: number; solicitudes?: number };

/**
 * Qué número lleva cada pestaña. Sale de `MODULOS` (el mismo que pinta el sidebar): un módulo con
 * `insignia` la enseña en la pestaña que abre cualquiera de sus pantallas.
 */
function insigniaDePestana(href: string): keyof Insignias | undefined {
  return Object.values(MODULOS).find((m) => m.insignia && m.pestanas.some((p) => href === p.href || href.startsWith(`${p.href}/`)))
    ?.insignia;
}

export function BarraInferior({
  rol,
  menuAbierto,
  onAbrirMenu,
  insignias,
}: {
  rol: Rol;
  menuAbierto: boolean;
  onAbrirMenu: () => void;
  insignias?: Insignias;
}) {
  const [accionesRapidasAbiertas, setAccionesRapidasAbiertas] = useState(false);
  const t = useTranslations("nav");
  const tRapidas = useTranslations("accesoRapido");
  const ruta = usePathname();
  const permisos = usePermisos();
  const pestanas = pestanasMoviles(rol, permisos);

  const activa = pestanas
    .filter((p) => p.tipo === "enlace" && esRutaActiva(ruta, p.href))
    .sort((a, b) =>
      a.tipo === "enlace" && b.tipo === "enlace" ? b.href.length - a.href.length : 0,
    )[0];

  // Distribuir en 5 ranuras con el botón de acción rápida en el centro
  const p0 = pestanas[0];
  const p1 = pestanas[1];
  const p2 = pestanas[2];
  // El estudiante tiene cuatro pestañas fijas y ningún botón central de acciones
  // rápidas: Inicio · Clases · Tareas · Más.
  const cuatro = rol === "estudiante";
  const pMas = pestanas.find((p) => p.tipo === "mas") ?? pestanas[pestanas.length - 1];

  // Lo que no tiene pestaña propia se suma en «Más»: en el móvil los números del sidebar no se veían.
  const visibles = [p0, p1, p2].flatMap((p) =>
    p?.tipo === "enlace" ? [insigniaDePestana(p.href)] : [],
  );
  const numeroDe = (pestana: PestanaMovil): number => {
    if (pestana.tipo === "enlace") {
      const clave = insigniaDePestana(pestana.href);

      return clave ? (insignias?.[clave] ?? 0) : 0;
    }

    return (["vencidos", "solicitudes"] as const)
      .filter((k) => !visibles.includes(k))
      .reduce((n, k) => n + (insignias?.[k] ?? 0), 0);
  };

  const renderItem = (pestana: PestanaMovil | undefined, clave: string) => {
    if (!pestana) return <li key={clave} />;
    const Icono = pestana.icono;
    const numero = numeroDe(pestana);
    // Rojo solo para lo vencido, como en el sidebar; «Más» es rojo si esconde algo vencido.
    const roja =
      pestana.tipo === "enlace" ? insigniaDePestana(pestana.href) === "vencidos" : !visibles.includes("vencidos") && (insignias?.vencidos ?? 0) > 0;
    const esActiva = pestana.tipo === "mas" ? menuAbierto : pestana === activa;
    const clases = cn(
      "group flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transicion-control outline-none focus-visible:bg-muted active:scale-95",
      esActiva ? "text-marca-500 font-bold" : "text-tinta-2",
    );
    const contenido = (
      <>
        {/* La pestaña activa sube el icono 2 px: se nota el cambio sin que nada
            salte, y en grises sigue leyéndose por el peso del texto. */}
        <span className="relative">
          <Icono
            className={cn(
              "size-5 transition-transform duration-(--duracion-media) ease-salida",
              esActiva && "-translate-y-0.5",
            )}
          />
          {numero > 0 && (
            <span
              data-insignia
              className={cn(
                "absolute -top-1.5 left-3 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-background px-1 text-[10px] leading-none font-semibold tabular-nums",
                roja ? "bg-status-danger text-white" : "bg-tinta text-background",
              )}
            >
              {numero > 99 ? "99+" : numero}
            </span>
          )}
        </span>
        <span className="max-w-full truncate px-1">{t(pestana.etiqueta)}</span>
        {numero > 0 && <span className="sr-only">{t("badgeCount", { count: numero })}</span>}
      </>
    );

    return (
      <li key={clave} className="flex h-full items-center justify-center">
        {pestana.tipo === "enlace" ? (
          <Link
            href={pestana.href}
            prefetch
            aria-current={esActiva ? "page" : undefined}
            className={clases}
          >
            {contenido}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onAbrirMenu}
            aria-expanded={menuAbierto}
            className={cn(clases, "w-full")}
          >
            {contenido}
          </button>
        )}
      </li>
    );
  };

  // Mientras se contesta un examen la pantalla es del examen: sus botones Anterior/Siguiente/Entregar van
  // fijos abajo y las pestañas de la app quedarían encima (y un toque de más sacaría al estudiante del examen).
  if (ruta.startsWith("/portal/estudiante/examenes/intento/")) return null;

  return (
    <>
      <nav
        aria-label={t("mainNav")}
        className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t border-linea pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className={cn("grid h-16 items-center", cuatro ? "grid-cols-4" : "grid-cols-5")}>
          {/* Ranura 1: Inicio */}
          {renderItem(p0, "slot-0")}

          {/* Ranura 2: Módulo 1 */}
          {renderItem(p1, "slot-1")}

          {/* Ranura 3 (Central): Botón de Acción Rápida Elevado */}
          {!cuatro && (
          <li className="relative flex h-full items-center justify-center">
            <button
              type="button"
              onClick={() => setAccionesRapidasAbiertas(true)}
              aria-label={tRapidas("open")}
              className="group -mt-4 flex size-12 flex-col items-center justify-center rounded-full bg-marca-500 text-white shadow-elevada hover:bg-marca-600 transicion-control active:scale-90 focus-visible:ring-2 focus-visible:ring-marca-500"
            >
              <Zap className="size-6 transition-transform duration-(--duracion-rapida) ease-salida group-active:rotate-12" />
            </button>
          </li>
          )}

          {/* Ranura 4: Módulo 2 */}
          {renderItem(p2, "slot-2")}

          {/* Ranura 5: Menú Más */}
          {renderItem(pMas, "slot-mas")}
        </ul>
      </nav>

      <CajonAccionesRapidas
        abierto={accionesRapidasAbiertas}
        onCerrar={() => setAccionesRapidasAbiertas(false)}
        rol={rol}
      />
    </>
  );
}
