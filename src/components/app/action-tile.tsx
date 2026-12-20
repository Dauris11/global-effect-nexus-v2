import type { LucideIcon } from "@/components/ui/icon";

import { Link } from "@/i18n/navigation";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

const BASE =
  "group flex w-full items-center gap-3 rounded-card border border-linea bg-card p-4 text-left shadow-card transition-[box-shadow,border-color] duration-(--duracion-rapida) hover:-translate-y-0.5 hover:border-linea-fuerte hover:shadow-elevada focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/**
 * Tarjeta de acción rápida para los inicios («Registrar visita», «Subir calificaciones»).
 * Con `href` es un enlace; con `onClick`, un botón. El icono va en un tono de la paleta
 * ampliada fijo según el título (dic 2026): cada acceso se reconoce por su color.
 */
export function ActionTile({
  icon: Icono,
  title,
  hint,
  className,
  ...destino
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  className?: string;
} & ({ href: string; onClick?: undefined } | { onClick: () => void; href?: undefined })) {
  const color = clasesDeClave(title);
  const contenido = (
    <>
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-card transition-transform duration-(--duracion-media) group-hover:scale-105", color.suave, color.texto)}>
        <Icono aria-hidden className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-tinta">{title}</span>
        {hint && <span className="text-meta block truncate">{hint}</span>}
      </span>
    </>
  );

  return destino.href !== undefined ? (
    <Link href={destino.href} className={cn(BASE, className)}>
      {contenido}
    </Link>
  ) : (
    <button type="button" onClick={destino.onClick} className={cn(BASE, className)}>
      {contenido}
    </button>
  );
}
