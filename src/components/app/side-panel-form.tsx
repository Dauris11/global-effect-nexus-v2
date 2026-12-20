"use client";

import { ChevronDown, PenLine, type LucideIcon } from "@/components/ui/icon";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CLASES_TONO, tonoDeClave, type Tono } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

/**
 * Formulario en panel lateral (docs/ux-rules.md §6 y §7): encabezado, cuerpo con
 * desplazamiento y pie fijo (Cancelar / acción primaria). Solo lo obligatorio va a la
 * vista; lo opcional va en `moreDetails`, plegado en «Más detalles». Sin modo
 * normal/guiado ni rápido/completo.
 *
 * Pasa `action` (acción de servidor) o `onSubmit`; el botón primario es el único de la
 * pantalla mientras el panel está abierto. Para más de 12 campos, usa una página.
 */
export function SidePanelForm({
  open,
  onOpenChange,
  title,
  description,
  children,
  moreDetails,
  submitLabel,
  submitIcon,
  secondaryAction,
  pending,
  action,
  onSubmit,
  className,
  icon: Icono = PenLine,
  tono,
}: {
  /** Icono del encabezado (dic 2026): sin él, un lápiz. */
  icon?: LucideIcon;
  /** Tono de la paleta ampliada; sin él, uno fijo según el título (el mismo formulario, el mismo color). */
  tono?: Tono;
  open: boolean;
  onOpenChange: (abierto: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  moreDetails?: React.ReactNode;
  submitLabel: string;
  submitIcon?: React.ReactNode;
  /** Un segundo camino para el mismo formulario (p. ej. «Guardar y terminar» junto a «Guardar y agregar otra»). */
  secondaryAction?: { label: string; icon?: React.ReactNode; onClick: () => void };
  pending?: boolean;
  action?: (datos: FormData) => void | Promise<void>;
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  className?: string;
}) {
  const t = useTranslations("appUi");
  const [conDetalles, setConDetalles] = useState(false);
  const detalles = useRef<HTMLDivElement>(null);
  const color = CLASES_TONO[tono ?? tonoDeClave(title)];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className={className}>
        <form
          action={action}
          onSubmit={onSubmit}
          // Un campo plegado que no pasa la validación del navegador no se puede enfocar y el envío
          // se queda mudo: se despliega «Más detalles» para que la persona vea qué falta.
          onInvalidCapture={(e) => {
            if (detalles.current?.contains(e.target as Node)) setConDetalles(true);
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* Encabezado cálido (dic 2026): el icono del formulario en su tono, y el título grande. */}
          <header className="flex items-start gap-4 px-6 pt-6 pb-5 pr-16">
            <span aria-hidden className={cn("flex size-12 shrink-0 items-center justify-center rounded-card", color.suave, color.texto)}>
              <Icono className="size-6" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 pt-0.5">
              <SheetTitle className="text-[20px] leading-tight font-bold text-tinta">{title}</SheetTitle>
              {description ? <SheetDescription className="text-meta mt-1.5">{description}</SheetDescription> : <SheetDescription className="sr-only">{title}</SheetDescription>}
            </div>
          </header>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pt-1 pb-6">
            {children}

            {moreDetails && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-expanded={conDetalles}
                  onClick={() => setConDetalles((v) => !v)}
                  className="text-label flex w-full items-center justify-between rounded-full border border-dashed border-linea-fuerte px-4 py-2.5 font-semibold text-tinta-2 transition-colors hover:border-marca-500 hover:text-marca-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {t("panel.moreDetails")}
                  <ChevronDown aria-hidden className={cn("size-4 transition-transform duration-(--duracion-rapida)", conDetalles && "rotate-180")} />
                </button>
                {/* Plegado se OCULTA, no se desmonta: desmontado, sus campos no viajaban en el FormData y
                    editar sin desplegar vaciaba en la base lo que no se veía (descripción, fechas, estado…). */}
                <div ref={detalles} hidden={!conDetalles} className="mt-4 space-y-5">
                  {moreDetails}
                </div>
              </div>
            )}
          </div>

          <footer className="flex flex-wrap justify-end gap-2 border-t border-linea bg-surface-2 px-6 py-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                {t("panel.cancel")}
              </Button>
            </SheetClose>
            {secondaryAction && (
              <Button type="button" variant="outline" disabled={pending} onClick={secondaryAction.onClick}>
                {secondaryAction.icon}
                {secondaryAction.label}
              </Button>
            )}
            <Button type="submit" cargando={pending}>
              {submitIcon}
              {submitLabel}
            </Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}
