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
}: {
  etiquetaPrincipal: string;
  etiquetaResumen: string;
  contenidoPrincipal: ReactNode;
  contenidoResumen: ReactNode;
}) {
  return (
    <Tabs defaultValue="principal" className="space-y-6">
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
