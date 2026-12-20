"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

import type { WidgetFlotanteIA as Widget } from "./widget-flotante-ia";

/*
 * Elly AI flotante en diferido (medición del 20 dic 2026): el widget son más de mil líneas con markdown y
 * animaciones y viajaba en el JS de TODAS las páginas del portal, antes de que nadie lo abriera. Se carga
 * después del primer pintado, sin render en servidor (es un botón flotante que no aporta nada al HTML).
 */
const WidgetDinamico = dynamic(() => import("./widget-flotante-ia").then((m) => m.WidgetFlotanteIA), {
  ssr: false,
});

export function WidgetFlotanteIADiferido(props: ComponentProps<typeof Widget>) {
  return <WidgetDinamico {...props} />;
}
