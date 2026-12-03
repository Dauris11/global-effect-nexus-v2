"use client";

import type { ReactNode } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Organiza una pantalla en dos pestañas limpias manteniendo sus secciones
 * renderizadas en el servidor.
 */
export function PanelConPestanas({
  etiquetaPrincipal,
  etiquetaResumen,
  contenidoPrincipal,
  contenidoResumen,
  resumenInicial = false,
}: {
  etiquetaPrincipal: string;
  etiquetaResumen: string;
  contenidoPrincipal: ReactNode;
  contenidoResumen: ReactNode;
  /** Abre en la segunda pestaña: un enlace filtrado (p. ej. `?periodo=`) pertenece a ella. */
  resumenInicial?: boolean;
}) {
  return (
    <Tabs defaultValue={resumenInicial ? "resumen" : "principal"} className="space-y-6">
      <TabsList className="w-fit">
        <TabsTrigger value="principal">{etiquetaPrincipal}</TabsTrigger>
        <TabsTrigger value="resumen">{etiquetaResumen}</TabsTrigger>
      </TabsList>

      <TabsContent value="principal" className="space-y-6">
        {contenidoPrincipal}
      </TabsContent>

      <TabsContent value="resumen" className="space-y-8">
        {contenidoResumen}
      </TabsContent>
    </Tabs>
  );
}
