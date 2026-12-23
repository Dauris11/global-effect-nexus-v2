"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useHeroPausado, useMovimientoPermitido } from "@/components/landing/hero-movimiento";
import { cn } from "@/lib/utils";

/**
 * Video de fondo del hero.
 *
 * Reglas, en orden de importancia:
 *  1. Ahorro de datos o «reducir movimiento»: el video NO existe. Ni `<source>` ni `preload`: lo que
 *     se ve es la imagen del servidor.
 *  2. En cualquier otro caso, también en el móvil (la Fundación quiere el video en la portada): los
 *     `src` se asignan DESPUÉS de `requestIdleCallback`, para que la imagen (el LCP) pinte primero.
 *     El original son 13 s de tomas limpias del promocional (sin entrevistas ni rótulos, que en pantalla
 *     completa salían cortados), a 720p y sin audio.
 *  3. Se pausa solo cuando el hero sale de la pantalla o la pestaña se oculta: gasta CPU en vano.
 *  4. El botón de pausa (`BotonPausaHero`) es de la persona: si lo pulsa, el scroll no lo reanuda.
 */
export function HeroMedia({ mp4, webm, poster, className }: { mp4: string; webm?: string; poster: string; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const permitido = useMovimientoPermitido();
  const pausado = useHeroPausado();
  const [libre, setLibre] = useState(false);
  const [listo, setListo] = useState(false);
  const [enPantalla, setEnPantalla] = useState(true);
  const [pestanaVisible, setPestanaVisible] = useState(true);
  const activo = permitido && libre;

  useEffect(() => {
    if (!("requestIdleCallback" in window)) {
      const plazo = setTimeout(() => setLibre(true), 300);

      return () => clearTimeout(plazo);
    }
    const id = window.requestIdleCallback(() => setLibre(true), { timeout: 1500 });

    return () => window.cancelIdleCallback(id);
  }, []);

  useEffect(() => {
    const contenedor = video.current?.parentElement;

    if (!activo || !contenedor) return;

    const observador = new IntersectionObserver(([entrada]) => setEnPantalla(entrada.isIntersecting), { threshold: 0.1 });
    const alCambiarPestana = () => setPestanaVisible(!document.hidden);

    observador.observe(contenedor);
    document.addEventListener("visibilitychange", alCambiarPestana);

    return () => {
      observador.disconnect();
      document.removeEventListener("visibilitychange", alCambiarPestana);
    };
  }, [activo]);

  const reproducir = activo && !pausado && enPantalla && pestanaVisible;

  useEffect(() => {
    const elemento = video.current;

    if (!elemento) return;
    // `play()` devuelve una promesa que se rechaza si el navegador lo impide: no es un error de la página.
    if (reproducir) void elemento.play().catch(() => {});
    else elemento.pause();
  }, [reproducir, activo]);

  const alMontar = useCallback((elemento: HTMLVideoElement | null) => {
    video.current = elemento;
    // Los `<source>` llegan con el render: hay que pedirle al video que los lea.
    elemento?.load();
  }, []);

  if (!activo) return null;

  return (
    <video
      ref={alMontar}
      muted
      loop
      playsInline
      preload="none"
      poster={poster}
      aria-hidden
      tabIndex={-1}
      data-listo={listo}
      onCanPlay={() => setListo(true)}
      // -z-20 como la imagen y después de ella en el DOM: queda sobre la foto y bajo el velo (-z-10).
      className={cn("hero-video absolute inset-0 -z-20 size-full object-cover object-center", className)}
    >
      {/* WebM primero: pesa menos y decodifica bien en Chrome y Firefox; el MP4 es para Safari. */}
      {webm && <source src={webm} type="video/webm" />}
      <source src={mp4} type={mp4.endsWith(".webm") ? "video/webm" : "video/mp4"} />
    </video>
  );
}
