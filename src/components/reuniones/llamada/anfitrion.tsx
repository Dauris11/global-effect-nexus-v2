"use client";

import { useEffect } from "react";
import { NextIntlClientProvider, useLocale } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";

import { SalaNativa } from "../sala-nativa";
import { useLlamada } from "./proveedor";

/** Pinta la reunión registrada: entera en su página y flotando en las demás, sin desmontarla al pasar de una a otra. */
export function AnfitrionLlamada() {
  const { llamada, viva, cerrar, alCambiarFase } = useLlamada();
  const ruta = usePathname();
  const router = useRouter();
  const idioma = useLocale();
  const enSuPagina = llamada?.ruta === ruta;
  // Irse antes de entrar, o colgar desde la ventana flotante, suelta la cámara: ya no hay llamada que mantener.
  const sobra = !enSuPagina && !viva;

  useEffect(() => {
    if (sobra) cerrar();
  }, [sobra, cerrar]);

  if (!llamada || sobra) return null;

  return (
    <NextIntlClientProvider locale={idioma} messages={llamada.mensajes}>
      <SalaNativa key={llamada.sala.reunionId} {...llamada.sala} mini={!enSuPagina} volver={() => router.push(llamada.ruta)} alCambiarFase={alCambiarFase} />
    </NextIntlClientProvider>
  );
}
