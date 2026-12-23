"use client";

import { Button } from "@/components/ui/button";
import type { LucideIcon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Un control de la llamada: icono con su nombre debajo. Solo con el icono había que adivinar o pasar el ratón por
 * encima, y en el teléfono no hay ratón. `accion` dice lo que hará al pulsarlo (para el lector de pantalla y el ratón).
 */
export function Control({
  icono: Icono, texto, accion, activo = false, apagado = false, globo, className, ...props
}: Omit<React.ComponentProps<typeof Button>, "variant" | "size" | "children"> & {
  icono: LucideIcon;
  texto: string;
  accion?: string;
  /** Encendido o abierto. */
  activo?: boolean;
  /** Micrófono o cámara apagados: tiene que saltar a la vista. */
  apagado?: boolean;
  /** Número sobre el icono (mensajes sin leer). */
  globo?: number;
}) {
  return (
    <Button
      type="button"
      variant={activo || apagado ? "default" : "outline"}
      title={accion ?? texto}
      aria-label={accion ? `${texto}: ${accion}` : texto}
      className={cn("relative h-14 min-w-[4.75rem] flex-col gap-0.5 px-3 font-medium max-sm:min-w-0 max-sm:px-1", className)}
      {...props}
    >
      <Icono className="size-5" />
      <span className="max-w-full truncate text-xs">{texto}</span>
      {globo ? <span className="text-meta absolute -top-1.5 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-tinta px-1 font-semibold text-background">{globo}</span> : null}
    </Button>
  );
}
