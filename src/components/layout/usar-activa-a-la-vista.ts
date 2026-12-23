"use client";

import { useEffect, useRef } from "react";

/**
 * Coloca a la vista el elemento activo de una fila que se desplaza en horizontal (pestañas y menús internos en el
 * teléfono): sin esto, lo abierto podía quedar fuera de la pantalla. Se mueve solo la fila; `scrollIntoView` movería
 * también la página.
 */
export function useActivaALaVista<T extends HTMLElement>(selector: string, clave: string | undefined) {
  const lista = useRef<T>(null);

  useEffect(() => {
    const fila = lista.current;
    const actual = fila?.querySelector<HTMLElement>(selector);

    if (fila && actual) fila.scrollLeft += actual.getBoundingClientRect().left - fila.getBoundingClientRect().left - (fila.clientWidth - actual.clientWidth) / 2;
  }, [selector, clave]);

  return lista;
}
