"use client";

import type { ReactNode } from "react";
import { UserRound } from "@/components/ui/icon";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

/**
 * La cara de una persona junto a su nombre, en TODO el sistema (pedido de la
 * Fundación, 3 dic 2026): quien pide o aprueba, a quién se asignó una tarea y
 * quién la delegó, el responsable de un proyecto, docentes y estudiantes.
 *
 * Sin foto se pinta el avatar POR DEFECTO (silueta neutra), no iniciales de
 * color: la Fundación pidió «la por defecto», y una silueta gris no compite con
 * el turquesa, que se reserva para lo activo.
 *
 * Con el `Avatar` de Radix y no un `<img>` suelto: si la ruta del bucket ya no
 * existe, cae a la silueta en vez de pintar una imagen rota. La URL llega ya
 * armada desde el servidor (`urlDeAvatar`), porque `almacen.ts` no se puede
 * importar en el cliente.
 */

const TAMANOS = {
  xs: { caja: "size-6", icono: "size-3.5", letra: "text-[9px]" },
  sm: { caja: "size-7", icono: "size-4", letra: "text-[10px]" },
  md: { caja: "size-8", icono: "size-4", letra: "text-[11px]" },
  lg: { caja: "size-10", icono: "size-5", letra: "text-[13px]" },
} as const;

const iniciales = (nombre: string) =>
  nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

export type TamanoAvatar = keyof typeof TAMANOS;

export function AvatarPersona({
  nombre,
  url,
  tamano = "md",
  className,
  nombreAlLado = false,
}: {
  /** Para el `alt` y las iniciales. */
  nombre?: string | null;
  /** El nombre ya se lee al lado: la foto va con `alt=""` para no repetirlo al lector de pantalla. */
  nombreAlLado?: boolean;
  url: string | null | undefined;
  tamano?: TamanoAvatar;
  className?: string;
}) {
  const medida = TAMANOS[tamano];

  return (
    <Avatar className={cn(medida.caja, "shrink-0", className)}>
      {url && <AvatarImage src={url} alt={nombreAlLado ? "" : (nombre ?? "")} loading="lazy" />}
      {/* Sin foto, las iniciales en el tono de la persona (dic 2026): un equipo de círculos grises no se distingue. */}
      <AvatarFallback className={cn("font-bold", nombre ? [clasesDeClave(nombre).suave, clasesDeClave(nombre).texto] : "bg-muted text-tinta-3", medida.letra)}>
        {nombre ? <span aria-hidden={nombreAlLado || undefined}>{iniciales(nombre)}</span> : <UserRound aria-hidden className={medida.icono} />}
      </AvatarFallback>
    </Avatar>
  );
}

/**
 * Avatar + nombre (+ una segunda línea opcional). Es la forma de escribir a una
 * persona en tablas y tarjetas; el nombre se trunca para que la foto nunca
 * empuje la columna.
 */
export function PersonaConFoto({
  nombre,
  url,
  secundario,
  tamano = "md",
  className,
  claseNombre,
}: {
  nombre: string;
  url: string | null | undefined;
  secundario?: ReactNode;
  tamano?: TamanoAvatar;
  className?: string;
  claseNombre?: string;
}) {
  return (
    <span className={cn("inline-flex max-w-full min-w-0 items-center gap-2", className)}>
      <AvatarPersona nombre={nombre} nombreAlLado url={url} tamano={tamano} />
      <span className="min-w-0">
        <span className={cn("block truncate", claseNombre)}>{nombre}</span>
        {secundario && <span className="text-meta block truncate">{secundario}</span>}
      </span>
    </span>
  );
}

/**
 * Varias personas a la vez (los asignados de una tarea): las caras superpuestas
 * y, al lado, los nombres unidos. Se enseñan hasta `maximo` caras; el resto ya
 * está en el texto, así que no hace falta un «+2» que no dice quién.
 */
export function GrupoPersonasConFoto({
  personas,
  maximo = 3,
  tamano = "xs",
  className,
}: {
  personas: readonly { nombre: string; foto: string | null }[];
  maximo?: number;
  tamano?: TamanoAvatar;
  className?: string;
}) {
  if (personas.length === 0) return null;

  return (
    <span className={cn("inline-flex max-w-full min-w-0 items-center gap-1.5", className)}>
      <span className="flex shrink-0 -space-x-1.5">
        {personas.slice(0, maximo).map((p, i) => (
          <AvatarPersona key={`${p.nombre}-${i}`} url={p.foto} tamano={tamano} className="ring-2 ring-card" />
        ))}
      </span>
      <span className="truncate">{personas.map((p) => p.nombre).join(", ")}</span>
    </span>
  );
}
