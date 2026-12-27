"use client";

import { Button } from "@/components/ui/button";
import { Map } from "@/components/ui/icon";
import { EVENTO_RECORRIDO } from "@/lib/recorrido-evento";

/** Repite el recorrido entero desde Ayuda. */
export function BotonRecorrido({ texto }: { texto: string }) {
  return (
    <Button onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_RECORRIDO))}>
      <Map className="size-4" />
      {texto}
    </Button>
  );
}
