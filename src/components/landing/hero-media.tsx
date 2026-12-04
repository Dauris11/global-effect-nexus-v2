"use client";

import { Pause, Play } from "@/components/ui/icon";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Video de fondo del hero (WCAG 2.2.2: movimiento de más de 5 s ⇒ control de pausa).
 *
 * Reglas, en orden de importancia:
 *  1. Ahorro de datos o «reducir movimiento»: el video NO existe. Ni `<source>` ni `preload`: lo que
 *     se ve es la imagen del servidor.
 *  2. En cualquier otro caso, también en el móvil (la Fundación quiere el video en la portada): los
 *     `src` se asignan DESPUÉS de `requestIdleCallback`, para que la imagen (el LCP) pinte primero.
 *     Son 13 s de tomas limpias del promocional (sin entrevistas ni rótulos, que en pantalla
 *     completa salían cortados), a 720p como el original y sin audio.
 *  En pantallas anchas se ancla a la izquierda y arriba: lo que sobra al cubrir se recorta por la
 *  esquina inferior derecha, donde el original trae la marca de agua (retocada con `delogo`).
 *  3. Se pausa solo cuando el hero sale de la pantalla o la pestaña se oculta: gasta CPU en vano.
 *  4. El botón de pausa es de la persona: si lo pulsa, el scroll no lo reanuda.
 */
const MENOS_MOVIMIENTO = "(prefers-reduced-motion: reduce)";

type ConConexion = { connection?: { saveData?: boolean } };

/**
 * Los textos del botón llegan como props: la portada no carga el espacio `landing` en el cliente
 * (se serializaría entero) y `useTranslations` fallaba aquí con MISSING_MESSAGE.
 */
export function HeroMedia({
  mp4,
  webm,
  poster,
  textos,
}: {
  mp4: string;
  webm: string;
  poster: string;
  textos: { pausar: string; reproducir: string };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [activo, setActivo] = useState(false);
  const [listo, setListo] = useState(false);
  const [pausadoPorPersona, setPausadoPorPersona] = useState(false);
  const [enPantalla, setEnPantalla] = useState(true);
  const [pestanaVisible, setPestanaVisible] = useState(true);

  // 1 y 2: ¿corresponde montar el video? Se decide en el cliente y tras quedar libre el hilo.
  useEffect(() => {
    const quieta = window.matchMedia(MENOS_MOVIMIENTO);
    const ahorro = (navigator as Navigator & ConConexion).connection?.saveData === true;
    let identificador: number | undefined;
    let plazo: ReturnType<typeof setTimeout> | undefined;

    const evaluar = () => {
      const corresponde = !quieta.matches && !ahorro;

      if (!corresponde) {
        setActivo(false);
        setListo(false);

        return;
      }

      const montar = () => setActivo(true);

      if ("requestIdleCallback" in window) identificador = window.requestIdleCallback(montar, { timeout: 1500 });
      else plazo = setTimeout(montar, 300);
    };

    evaluar();
    quieta.addEventListener("change", evaluar);

    return () => {
      quieta.removeEventListener("change", evaluar);
      if (identificador !== undefined) window.cancelIdleCallback(identificador);
      if (plazo) clearTimeout(plazo);
    };
  }, []);

  // 3: pausa fuera de la pantalla y con la pestaña oculta.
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

  const reproducir = activo && !pausadoPorPersona && enPantalla && pestanaVisible;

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
    <>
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
        className="hero-video absolute inset-0 -z-20 size-full object-cover object-center lg:object-[0%_15%]"
      >
        {/* WebM primero: pesa menos y decodifica bien en Chrome y Firefox; el MP4 es para Safari. */}
        <source src={webm} type="video/webm" />
        <source src={mp4} type="video/mp4" />
      </video>

      <Button
        type="button"
        variant="secondary"
        size="icon-lg"
        onClick={() => setPausadoPorPersona((p) => !p)}
        aria-label={pausadoPorPersona ? textos.reproducir : textos.pausar}
        title={pausadoPorPersona ? textos.reproducir : textos.pausar}
        // Arriba a la derecha, bajo la barra: abajo están los accesos rápidos.
        className="absolute top-[84px] right-4 z-10 rounded-full border-white/25! bg-white/10! text-white! backdrop-blur-md hover:bg-white/20! md:right-6 lg:right-8"
      >
        {pausadoPorPersona ? <Play aria-hidden /> : <Pause aria-hidden />}
      </Button>
    </>
  );
}
