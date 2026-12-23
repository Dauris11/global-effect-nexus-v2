"use client";

import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Pause, Play } from "@/components/ui/icon";

const MENOS_MOVIMIENTO = "(prefers-reduced-motion: reduce)";

type ConConexion = { connection?: { saveData?: boolean } };

/** Ni video ni avance solo con «reducir movimiento» o ahorro de datos. En el servidor, falso: primero pinta la foto. */
export function useMovimientoPermitido(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const quieta = window.matchMedia(MENOS_MOVIMIENTO);

      quieta.addEventListener("change", avisar);

      return () => quieta.removeEventListener("change", avisar);
    },
    () => !window.matchMedia(MENOS_MOVIMIENTO).matches && (navigator as Navigator & ConConexion).connection?.saveData !== true,
    () => false,
  );
}

/*
 * La pausa es UNA para todo el hero: el video de fondo y las diapositivas viven en componentes distintos, y dos botones
 * de pausa en la misma pantalla no se entienden.
 */
let pausado = false;
const oyentes = new Set<() => void>();

export function useHeroPausado(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar);

      return () => oyentes.delete(avisar);
    },
    () => pausado,
    () => false,
  );
}

/** Todo movimiento de más de 5 s necesita control de pausa (WCAG 2.2.2). */
export function BotonPausaHero({ textos }: { textos: { pausar: string; reproducir: string } }) {
  const enPausa = useHeroPausado();
  const permitido = useMovimientoPermitido();

  if (!permitido) return null;
  const etiqueta = enPausa ? textos.reproducir : textos.pausar;

  return (
    <Button
      type="button"
      variant="secondary"
      size="icon-lg"
      onClick={() => {
        pausado = !pausado;
        oyentes.forEach((avisar) => avisar());
      }}
      aria-label={etiqueta}
      title={etiqueta}
      // Arriba a la derecha, bajo la barra: abajo están los accesos rápidos.
      className="absolute top-[84px] right-4 z-10 rounded-full border-white/25! bg-white/10! text-white! backdrop-blur-md hover:bg-white/20! md:right-6 lg:right-8"
    >
      {enPausa ? <Play aria-hidden /> : <Pause aria-hidden />}
    </Button>
  );
}
