"use client";

import { useRef } from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { X } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/**
 * Panel lateral (docs/ux-rules.md §6): crear o editar sin salir de la lista.
 *
 * En escritorio y tablet (≥ sm) entra por la derecha y mide 480–560 px. En el teléfono es una HOJA INFERIOR,
 * como en una app nativa: sube desde abajo, deja ver un borde de la página (que se toca para cerrar), lleva un
 * asa que se arrastra hacia abajo para cerrarla y respeta la zona segura del iPhone. Va sobre Radix Dialog: foco
 * atrapado, Escape y lectores de pantalla ya resueltos. Para formularios usa `SidePanelForm`.
 */
const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;
const SheetTitle = SheetPrimitive.Title;
const SheetDescription = SheetPrimitive.Description;

/** Distancia (px) que hay que arrastrar el asa hacia abajo para cerrar la hoja en el teléfono. */
const UMBRAL_CIERRE = 96;

/** `centrado`: ventana al centro en tablet y escritorio, para formularios (23 dic 2026). Sin él, panel a la derecha para ver un detalle sin perder la lista. */
function SheetContent({ className, children, centrado = false, ...props }: React.ComponentProps<typeof SheetPrimitive.Content> & { centrado?: boolean }) {
  const t = useTranslations("appUi");
  const contenido = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const arrastre = useRef<{ inicio: number; delta: number } | null>(null);

  // El arrastre vive solo en el asa: si viviera en toda la hoja competiría con el desplazamiento del contenido.
  // Se mueve con `transform` directo (sin estado de React) para que siga al dedo a 60 fps.
  const alBajar = (e: React.PointerEvent<HTMLDivElement>) => {
    arrastre.current = { inicio: e.clientY, delta: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (contenido.current) contenido.current.style.transition = "none";
  };
  const alMover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!arrastre.current || !contenido.current) return;
    const delta = Math.max(0, e.clientY - arrastre.current.inicio);
    arrastre.current.delta = delta;
    contenido.current.style.transform = `translateY(${delta}px)`;
  };
  const alSoltar = () => {
    const nodo = contenido.current;
    const delta = arrastre.current?.delta ?? 0;
    arrastre.current = null;
    if (!nodo) return;
    nodo.style.transition = "";
    nodo.style.transform = "";
    if (delta > UMBRAL_CIERRE) cerrar.current?.click();
  };

  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay
        className={cn(
          "fixed inset-0 z-50 bg-ink/40",
          "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          "duration-(--duracion-media) ease-salida",
        )}
      />
      <SheetPrimitive.Content
        ref={contenido}
        data-slot="sheet-content"
        className={cn(
          // Teléfono: hoja inferior.
          "fixed inset-x-0 bottom-0 z-50 flex h-[92dvh] w-full flex-col overflow-y-auto overscroll-contain rounded-t-hoja bg-background pb-[env(safe-area-inset-bottom)] shadow-elevada outline-none",
          "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
          "sm:pb-0 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:slide-out-to-bottom-0",
          centrado
            ? // Al centro. `m-auto` y no `translate`: la animación de entrada ya usa la transformación.
              "sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-2rem)] sm:max-w-[640px] sm:rounded-hoja sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:fade-in-0 sm:data-[state=closed]:fade-out-0"
            : // Tablet y escritorio: panel a la derecha.
              "sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-dvh sm:w-[520px] sm:max-w-[560px] sm:rounded-l-hoja sm:rounded-r-none sm:data-[state=open]:slide-in-from-right sm:data-[state=closed]:slide-out-to-right",
          "duration-(--duracion-media) ease-salida",
          className,
        )}
        {...props}
      >
        <div
          aria-hidden
          onPointerDown={alBajar}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerCancel={alSoltar}
          className="sticky top-0 z-10 mx-auto -mb-3 flex h-6 w-24 shrink-0 cursor-grab touch-none items-center justify-center sm:hidden"
        >
          <span className="h-1.5 w-10 rounded-full bg-linea-fuerte" />
        </div>
        {children}
        <SheetPrimitive.Close
          ref={cerrar}
          aria-label={t("panel.close")}
          className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full text-tinta-2 transition-colors hover:bg-muted hover:text-tinta focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted sm:size-9"
        >
          <X className="size-4" />
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger };
