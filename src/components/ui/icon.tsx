import type { LucideIcon, LucideProps } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * La ÚNICA puerta a `lucide-react` (ronda 4, dic 2026). Las pantallas importan los iconos desde
 * aquí: así el ESLint (`no-restricted-imports`) puede impedir que alguien vuelva a meter otro
 * tamaño o trazo, y el día que cambie la librería se cambia este archivo.
 *
 * Estándar (docs/ux-rules.md · Iconos):
 *   sm 16 px  botones, chips y celdas
 *   md 18 px  sidebar y títulos de sección
 *   lg 20 px  encabezado de módulo y estado vacío (dentro de un contenedor de 40)
 *   xl 24 px  ilustraciones puntuales
 * Trazo 1.75 en todos: lo fija `globals.css` para cualquier `svg.lucide`, así que también vale para
 * los iconos que se pintan con `<Pencil className="size-4" />` sin pasar por `<Icon>`.
 * 12 y 14 px solo dentro de un badge.
 */
export * from "lucide-react";

const TAMANO = { sm: "size-4", md: "size-[18px]", lg: "size-5", xl: "size-6" } as const;

export type TamanoIcono = keyof typeof TAMANO;

export function Icon({
  icono: Icono,
  size = "sm",
  className,
  ...props
}: Omit<LucideProps, "size" | "ref"> & { icono: LucideIcon; size?: TamanoIcono }) {
  return <Icono aria-hidden strokeWidth={1.75} className={cn(TAMANO[size], className)} {...props} />;
}
