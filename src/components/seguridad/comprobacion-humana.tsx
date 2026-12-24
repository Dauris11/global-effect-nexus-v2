"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "next-intl";

type Turnstile = {
  render: (sitio: HTMLElement, opciones: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

const CLAVE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
const GUION = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let carga: Promise<Turnstile> | null = null;

const cargar = () =>
  (carga ??= new Promise<Turnstile>((listo, fallo) => {
    const guion = document.createElement("script");

    guion.src = GUION;
    guion.async = true;
    guion.onload = () => listo((window as unknown as { turnstile: Turnstile }).turnstile);
    guion.onerror = () => {
      // Sin esto, volver a abrir el formulario reutilizaría para siempre la carga que falló.
      carga = null;
      guion.remove();
      fallo(new Error("turnstile"));
    };
    document.head.append(guion);
  }));

/**
 * La casilla de Cloudflare. Pone su respuesta en el campo oculto `cf-turnstile-response` del formulario y la pasa a
 * `alResponder`. Sin clave no pinta nada. Cada respuesta sirve UNA vez: al cambiar `intento` pide otra.
 */
export function ComprobacionHumana({ alResponder, intento }: { alResponder?: (respuesta: string) => void; intento?: unknown }) {
  const sitio = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const avisar = useRef(alResponder);
  const idioma = useLocale();

  useEffect(() => {
    avisar.current = alResponder;
  }, [alResponder]);

  useEffect(() => {
    if (!CLAVE) return;
    let vivo = true;
    let api: Turnstile | null = null;

    cargar()
      .then((t) => {
        if (!vivo || !sitio.current) return;
        api = t;
        id.current = t.render(sitio.current, {
          sitekey: CLAVE,
          language: idioma,
          size: "flexible",
          callback: (r: string) => avisar.current?.(r),
          "expired-callback": () => avisar.current?.(""),
        });
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
      if (api && id.current) api.remove(id.current);
      id.current = null;
    };
  }, [idioma]);

  useEffect(() => {
    if (id.current) (window as unknown as { turnstile?: Turnstile }).turnstile?.reset(id.current);
  }, [intento]);

  return CLAVE ? <div ref={sitio} className="min-h-[65px]" /> : null;
}
