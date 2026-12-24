"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const OCULTAR_MS = 3000;

/**
 * La sala a pantalla completa con los controles flotando sobre el video.
 *
 * Va a pantalla completa la PÁGINA entera y no solo la sala: los menús y los avisos se pintan en `body` y, si no, no se
 * verían. Donde el navegador no la ofrece (iPhone), la sala cubre la ventana igual.
 */
export function usePantallaCompleta(posible: boolean) {
  const [pedida, setPedida] = useState(false);
  const [visibles, setVisibles] = useState(true);
  const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sala = useRef<HTMLDivElement>(null);
  const completa = pedida && posible;

  const mostrar = useCallback(() => {
    clearTimeout(reloj.current);
    setVisibles(true);
    const ocultar = () => {
      // Con un menú abierto o el foco del teclado en un control, esconderlos dejaría a la persona sin saber dónde está.
      if (sala.current?.querySelector('[data-flotante] :is([data-state="open"], :focus-visible)')) reloj.current = setTimeout(ocultar, OCULTAR_MS);
      else setVisibles(false);
    };

    reloj.current = setTimeout(ocultar, OCULTAR_MS);
  }, []);
  const alternar = useCallback(() => {
    if (completa) {
      setPedida(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);

      return;
    }
    setPedida(true);
    mostrar();
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, [completa, mostrar]);

  useEffect(() => {
    if (!completa) return;
    const alCambiar = () => !document.fullscreenElement && setPedida(false);
    // Sin pantalla completa del navegador, Escape no hace nada por sí solo.
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.fullscreenElement) setPedida(false);
      else mostrar();
    };
    const desborde = document.documentElement.style.overflow;

    document.documentElement.style.overflow = "hidden";
    document.addEventListener("fullscreenchange", alCambiar);
    document.addEventListener("keydown", alTeclear);

    return () => {
      clearTimeout(reloj.current);
      document.documentElement.style.overflow = desborde;
      document.removeEventListener("fullscreenchange", alCambiar);
      document.removeEventListener("keydown", alTeclear);
      // Al pasar a la ventana flotante o colgar, el portal no puede quedarse a pantalla completa.
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [completa, mostrar]);

  return {
    completa,
    controlesVisibles: !completa || visibles,
    alternar,
    sala,
    gestos: {
      onPointerMove: (e: React.PointerEvent) => completa && e.pointerType !== "touch" && mostrar(),
      // Con el dedo no hay «mover»: un toque sobre el video los enseña o los esconde.
      onPointerUp: (e: React.PointerEvent) => {
        if (!completa || e.pointerType !== "touch" || (e.target as Element).closest("button, a, input, select, aside, [data-flotante]")) return;
        if (visibles) {
          clearTimeout(reloj.current);
          setVisibles(false);
        } else mostrar();
      },
    },
  };
}
