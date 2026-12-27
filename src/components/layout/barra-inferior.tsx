"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";

import { Diferido, type Insignias } from "@/components/layout/diferido";
import { usePermisos } from "@/components/layout/proveedor-permisos";
import { Link, usePathname } from "@/i18n/navigation";
import { esRutaActiva, pestanasMoviles, type PestanaMovil } from "@/lib/nav";
import { MODULOS } from "@/lib/nav-modulos";
import type { Rol } from "@/lib/rbac";
import { cn } from "@/lib/utils";

// El orbe arrastra `motion` y `thinking-orbs` (~50 KB gz) y la barra está en TODAS las páginas: se
// carga aparte, después de pintar. Solo existe en el cliente (canvas), así que la caja vacía del mismo
// tamaño es exactamente lo que ya se veía antes de hidratar.
const AiOrb = dynamic(() => import("@/components/ui/ai-orb").then((m) => m.AiOrb), {
  ssr: false,
  loading: () => <span aria-hidden className="inline-block size-8 shrink-0" />,
});

/**
 * Pestañas fijas abajo, solo en el móvil (docs/09-sistema-visual.md §3).
 *
 * Ofrece una experiencia completamente nativa en teléfonos móviles:
 * - 4 destinos clave + Elly AI en el centro (dic 2026). Antes el centro era un rayo que abría un cajón de
 *   accesos rápidos que repetían el menú; Elly es lo que de verdad se usa a mano desde el teléfono, y así deja de
 *   flotar un botón encima del contenido.
 * - Menú "Más" como hoja lateral completa.
 * - Soporte de áreas seguras (safe-area-inset-bottom) para iPhones modernos.
 */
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
  conAsistente = false,
}: {
  rol: Rol;
  menuAbierto: boolean;
  onAbrirMenu: () => void;
  /** Llegan después de las pestañas: la barra se pinta sin esperarlas. */
  insignias?: Promise<Insignias>;
  /** La persona tiene `ia.usar`: el centro de la barra abre Elly. Sin él, cuatro pestañas. */
  conAsistente?: boolean;
}) {
  const t = useTranslations("nav");
  const tIA = useTranslations("widgetIA");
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
  // Sin Elly, cuatro pestañas: Inicio · dos módulos · Más.
  const cuatro = !conAsistente;
  const pMas = pestanas.find((p) => p.tipo === "mas") ?? pestanas[pestanas.length - 1];

  // Lo que no tiene pestaña propia se suma en «Más»: en el móvil los números del sidebar no se veían.
  const visibles = [p0, p1, p2].flatMap((p) =>
    p?.tipo === "enlace" ? [insigniaDePestana(p.href)] : [],
  );
  const numeroDe = (pestana: PestanaMovil, numeros: Insignias): number => {
    if (pestana.tipo === "enlace") {
      const clave = insigniaDePestana(pestana.href);

      return clave ? (numeros[clave] ?? 0) : 0;
    }

    return (["vencidos", "solicitudes"] as const)
      .filter((k) => !visibles.includes(k))
      .reduce((n, k) => n + (numeros[k] ?? 0), 0);
  };

  const renderItem = (pestana: PestanaMovil | undefined, clave: string) => {
    if (!pestana) return <li key={clave} />;
    const Icono = pestana.icono;
    // Rojo solo para lo vencido, como en el sidebar; «Más» es rojo si esconde algo vencido.
    const esRoja = (numeros: Insignias) =>
      pestana.tipo === "enlace" ? insigniaDePestana(pestana.href) === "vencidos" : !visibles.includes("vencidos") && (numeros.vencidos ?? 0) > 0;
    const esActiva = pestana.tipo === "mas" ? menuAbierto : pestana === activa;
    const clases = cn(
      "group flex h-full flex-col items-center justify-center gap-1 text-xs font-medium transicion-control outline-none focus-visible:bg-muted active:scale-95",
      esActiva ? "text-marca-700 font-bold" : "text-tinta-2",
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
          {insignias && (
            <Diferido promesa={insignias}>
              {(numeros) => {
                const numero = numeroDe(pestana, numeros);

                return numero > 0 ? (
                  <span
                    data-insignia
                    className={cn(
                      "absolute -top-1.5 left-3 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-background px-1 text-[10px] leading-none font-semibold tabular-nums",
                      esRoja(numeros) ? "bg-status-danger text-background" : "bg-tinta text-background",
                    )}
                  >
                    {numero > 99 ? "99+" : numero}
                  </span>
                ) : null;
              }}
            </Diferido>
          )}
        </span>
        <span className="max-w-full truncate px-1">{t(pestana.etiqueta)}</span>
        {/* Después del nombre, como antes: el lector dice «Inicio, 3 pendientes» y no al revés. */}
        {insignias && (
          <Diferido promesa={insignias}>
            {(numeros) => {
              const numero = numeroDe(pestana, numeros);

              return numero > 0 ? <span className="sr-only">{t("badgeCount", { count: numero })}</span> : null;
            }}
          </Diferido>
        )}
      </>
    );

    return (
      <li key={clave} className="flex h-full items-center justify-center">
        {pestana.tipo === "enlace" ? (
          <Link
            href={pestana.href}
            // Sin `prefetch` completo (medición del 20 dic 2026): renderizaba cada pestaña con sus consultas al
            // abrir el portal en el móvil. La precarga por defecto (hasta el `loading`) basta para que el toque
            // responda al instante.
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

          {/* Ranura 3 (central): Elly AI. Abre el mismo chat que en escritorio (evento `abrir-widget-ia`). */}
          {!cuatro && (
            <li className="relative flex h-full items-center justify-center">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("abrir-widget-ia"))}
                aria-label={tIA("botonFlotante")}
                data-recorrido="elly"
                className="-mt-4 flex size-14 items-center justify-center rounded-full border border-linea bg-card shadow-elevada transicion-control outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90"
              >
                <AiOrb estado="idle" tamano="md" continuo />
              </button>
            </li>
          )}

          {/* Ranura 4: Módulo 2 */}
          {renderItem(p2, "slot-2")}

          {/* Ranura 5: Menú Más */}
          {renderItem(pMas, "slot-mas")}
        </ul>
      </nav>
    </>
  );
}
