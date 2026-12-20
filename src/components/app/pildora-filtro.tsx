import type { LucideIcon } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { PILDORA_FILTRO } from "@/lib/paleta";
import { cn } from "@/lib/utils";

/**
 * Fila de píldoras para elegir QUÉ se ve (un período, un rol, un rango de fechas) cuando no hay
 * lista que buscar: `FilterBar` siempre pinta un buscador y escribe en la URL, y aquí no habría
 * nada que buscar o la elección es estado de un componente (el período de una ficha no debe
 * acabar en la URL). Mismo aspecto que los chips de `FilterBar`. Sustituye a `FilaChips`.
 */
export function FilaPildoras({
  etiqueta,
  className,
  children,
}: {
  /** Para lectores de pantalla: qué se elige. */
  etiqueta: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="group" aria-label={etiqueta} className={cn("flex flex-wrap items-center gap-2", className)}>
      {children}
    </div>
  );
}

type Props = {
  etiqueta: string;
  activo?: boolean;
  /** Solo cuando distingue algo (un rol, un origen); un icono repetido en cada período es ruido. */
  icono?: LucideIcon;
  className?: string;
};

/**
 * Una píldora: con `href` es un enlace (la elección vive en la URL y la página es de servidor);
 * sin él, un botón con `aria-pressed` para el estado de un componente cliente. Sustituye a `ChipFiltro`.
 */
export function PildoraFiltro({
  etiqueta,
  activo = false,
  icono: Icono,
  className,
  href,
  ...boton
}: Props &
  (
    | { href: string }
    | ({ href?: undefined } & Omit<React.ComponentProps<"button">, "className" | "children">)
  )) {
  const clases = cn(PILDORA_FILTRO.base, activo ? PILDORA_FILTRO.activa : PILDORA_FILTRO.inactiva, className);
  const contenido = (
    <>
      {Icono && <Icono aria-hidden className="size-4" />}
      {etiqueta}
    </>
  );

  if (href !== undefined) {
    return (
      <Link href={href} aria-current={activo ? "page" : undefined} className={clases}>
        {contenido}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={activo} className={clases} {...boton}>
      {contenido}
    </button>
  );
}
