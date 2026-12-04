"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";

import { CLASES_LISTA_PESTANAS, CLASES_PESTANA } from "@/components/ui/tabs-clases";

import { cn } from "@/lib/utils";

/**
 * Pestañas. El sistema las usa en dos escalas muy distintas:
 * como filtro (Todos / Becados / Cursos Técnicos) y como navegación de
 * formulario largo (las 6 secciones del expediente).
 *
 * Estilo subrayado, como las pestañas de Airbnb: sin caja gris alrededor, el
 * texto en tinta-2 y la activa en tinta semibold con una barra de 2 px debajo.
 * La lista se desplaza en horizontal si no cabe, en vez de partirse en dos.
 */

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  );
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        CLASES_LISTA_PESTANAS,
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        CLASES_PESTANA,
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none data-[state=active]:animate-velo", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
