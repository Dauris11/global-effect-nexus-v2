"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type ApiVentana = { requestWindow: (medidas: { width: number; height: number }) => Promise<Window> };

const api = () => (window as Window & { documentPictureInPicture?: ApiVentana }).documentPictureInPicture;
const sinCambios = () => () => undefined;

/** Las reglas de una hoja, con sus direcciones (las fuentes) absolutas: son relativas al archivo y ahí ya no hay archivo. */
function textoDeHoja(hoja: CSSStyleSheet): string {
  try {
    const base = hoja.href ?? document.baseURI;

    return [...hoja.cssRules].map((r) => r.cssText).join("\n").replace(/url\("(?!data:|blob:|#)([^"]+)"\)/g, (_, ruta: string) => `url("${new URL(ruta, base).href}")`);
  } catch {
    // Una hoja de otro origen no se deja leer: es de una extensión del navegador, no del portal.
    return "";
  }
}

/**
 * La ventana que queda encima de TODO, también fuera del navegador (Document Picture-in-Picture: Chrome y Edge de
 * escritorio). Se abre con su botón, porque el navegador exige un clic; y Chrome la abre solo al cambiar de pestaña
 * durante una llamada, si la persona se lo permitió: es lo que se quiere al compartir otra ventana.
 */
export function useVentanaExterna(activa: boolean) {
  const [ventana, setVentana] = useState<Window | null>(null);
  const actual = useRef<Window | null>(null);
  const abriendo = useRef(false);
  const soporta = useSyncExternalStore(sinCambios, () => Boolean(api()), () => false);

  const cerrar = useCallback(() => actual.current?.close(), []);
  const abrir = useCallback(async () => {
    if (actual.current) return actual.current.focus();
    if (abriendo.current) return;
    abriendo.current = true;
    try {
      const nueva = await api()!.requestWindow({ width: 380, height: 300 });
      const { documentElement: raiz } = nueva.document;

      // Es un documento en blanco: sin las hojas de estilo ni las clases del portal saldría sin diseño.
      const estilo = nueva.document.createElement("style");

      estilo.textContent = [...document.styleSheets].map(textoDeHoja).join("\n");
      nueva.document.head.append(estilo);
      for (const { name, value } of document.documentElement.attributes) raiz.setAttribute(name, value);
      nueva.document.body.className = document.body.className;
      nueva.document.title = document.title;
      nueva.addEventListener("pagehide", () => {
        actual.current = null;
        setVentana(null);
      });
      actual.current = nueva;
      setVentana(nueva);
    } catch {
      // El navegador no la dejó abrir (sin clic previo o bloqueada): la llamada sigue en la página.
    } finally {
      abriendo.current = false;
    }
  }, []);

  useEffect(() => {
    if (!activa || !soporta) return;
    // Nombre reciente del estándar: un navegador que no lo conozca lanza un error, y basta con el botón.
    const alSalir = (hacer: (() => void) | null) => {
      try {
        navigator.mediaSession?.setActionHandler("enterpictureinpicture" as MediaSessionAction, hacer);
      } catch {
        return;
      }
    };
    let sola = false;
    const alVolver = () => {
      if (!sola || document.visibilityState !== "visible") return;
      sola = false;
      cerrar();
    };

    alSalir(() => {
      sola = !actual.current;
      void abrir();
    });
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      alSalir(null);
      document.removeEventListener("visibilitychange", alVolver);
      cerrar();
    };
  }, [activa, soporta, abrir, cerrar]);

  return { soporta, ventana, abrir, cerrar };
}
