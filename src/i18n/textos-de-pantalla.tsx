"use client";

import { useMemo } from "react";
import { NextIntlClientProvider, useLocale, useMessages, type AbstractIntlMessages } from "next-intl";

/**
 * Suma los textos de una pantalla a los que ya puso el armazón. `NextIntlClientProvider` a secas los REEMPLAZA, y por eso
 * cada pantalla volvía a mandar el juego base entero: la misma página lo llevaba dos veces (28 dic 2026).
 */
export function TextosDePantalla({ messages, children }: { messages: AbstractIntlMessages; children: React.ReactNode }) {
  const locale = useLocale();
  const base = useMessages();
  const todos = useMemo(() => ({ ...base, ...messages }), [base, messages]);

  return (
    <NextIntlClientProvider locale={locale} messages={todos}>
      {children}
    </NextIntlClientProvider>
  );
}
