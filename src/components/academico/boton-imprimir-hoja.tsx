"use client";

import { Printer } from "@/components/ui/icon";

import { Button } from "@/components/ui/button";

/** Solo existe porque `window.print()` no se puede llamar desde el servidor; lo que sale lo decide `.hoja-imprimible`. */
export function BotonImprimirHoja({ etiqueta }: { etiqueta: string }) {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" aria-hidden />
      {etiqueta}
    </Button>
  );
}
