"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, CircleDollarSign, ClipboardList, GraduationCap, HeartHandshake, Home, UserRound, type LucideIcon } from "@/components/ui/icon";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

import { Paginado } from "@/components/app/paginado";
/**
 * Un icono por pestaña (pedido de la Fundación): Información, Familia/vivienda/salud, Académica,
 * Seguimiento y patrocinio, Costos. Se reconocen de un vistazo, también en el móvil.
 */
const ICONOS: Record<string, LucideIcon> = {
  info: UserRound,
  family: Home,
  academic: GraduationCap,
  followUp: HeartHandshake,
  costs: CircleDollarSign,
};

/**
 * Las pestañas del detalle del expediente. Son del CLIENTE a propósito: cada
 * apertura de la ficha deja UNA fila en el registro de lecturas
 * (`expediente.consultado`), y con pestañas por enlace cada clic recargaría la
 * página y contaría otra apertura. Todo el contenido llega una sola vez y las
 * pestañas solo lo muestran.
 *
 * La pestaña activa se refleja en la URL (`?seccion=`) con `replaceState`, sin
 * navegar: el enlace se puede compartir y volver a abrir en el mismo sitio.
 */
export function PestanasDetalle({
  pestanas,
  inicial,
  contenido,
}: {
  pestanas: readonly { clave: string; etiqueta: string }[];
  inicial: string;
  contenido: Record<string, React.ReactNode>;
}) {
  const t = useTranslations("records.v2");
  const [activa, setActiva] = useState(inicial);
  const [selectorAbierto, setSelectorAbierto] = useState(false);
  const actual = pestanas.find((p) => p.clave === activa) ?? pestanas[0];
  const IconoActual = ICONOS[actual?.clave ?? ""] ?? ClipboardList;

  const cambiar = (clave: string) => {
    setActiva(clave);

    try {
      const url = new URL(window.location.href);

      url.searchParams.set("seccion", clave);
      url.searchParams.delete("editar");
      window.history.replaceState(null, "", url);
    } catch {
      /* sin historial: la pestaña cambia igual */
    }
  };

  return (
    <Tabs value={activa} onValueChange={cambiar}>
      {/* Teléfono: un selector con la sección actual que abre una hoja con todas. La fila de cinco pestañas no
          cabía en 390 px, se desplazaba de lado y además seguía al dedo en vertical (revisión móvil, dic 2026). */}
      <button
        type="button"
        onClick={() => setSelectorAbierto(true)}
        aria-haspopup="dialog"
        aria-label={`${t("sectionsLabel")}: ${actual?.etiqueta ?? ""}`}
        className="mb-1 flex h-11 w-full items-center gap-2 rounded-campo border border-linea bg-card px-3 text-sm font-semibold text-marca-700 shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted sm:hidden"
      >
        <IconoActual aria-hidden className="size-4" />
        <span className="min-w-0 flex-1 truncate text-left">{actual?.etiqueta}</span>
        <ChevronDown aria-hidden className="size-4 text-tinta-2" />
      </button>

      <Sheet open={selectorAbierto} onOpenChange={setSelectorAbierto}>
        <SheetContent className="h-auto max-h-[80dvh]">
          <div className="border-b border-linea px-4 pt-4 pb-3 pr-16">
            <SheetTitle className="text-section">{t("sectionsLabel")}</SheetTitle>
            <SheetDescription className="sr-only">{actual?.etiqueta}</SheetDescription>
          </div>
          <ul className="px-2 py-2">
            <Paginado como="item">{pestanas.map((p) => {
              const Icono = ICONOS[p.clave] ?? ClipboardList;
              const esActiva = p.clave === activa;

              return (
                <li key={p.clave}>
                  <button
                    type="button"
                    aria-current={esActiva ? "page" : undefined}
                    onClick={() => {
                      cambiar(p.clave);
                      setSelectorAbierto(false);
                    }}
                    className={cn(
                      "flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted",
                      esActiva ? "bg-marca-50 font-semibold text-marca-700" : "text-tinta",
                    )}
                  >
                    <Icono aria-hidden className="size-5" />
                    <span className="min-w-0 flex-1">{p.etiqueta}</span>
                    {esActiva && <Check aria-hidden className="size-4" />}
                  </button>
                </li>
              );
            })}</Paginado>
          </ul>
        </SheetContent>
      </Sheet>

      <TabsList className="mb-1 hidden max-w-full justify-start overflow-x-auto sm:inline-flex">
        {pestanas.map((p) => {
          const Icono = ICONOS[p.clave] ?? ClipboardList;

          return (
            <TabsTrigger key={p.clave} value={p.clave} className="shrink-0 gap-1.5">
              <Icono aria-hidden className="size-4" />
              {p.etiqueta}
            </TabsTrigger>
          );
        })}
      </TabsList>

      {pestanas.map((p) => (
        <TabsContent key={p.clave} value={p.clave} className="min-w-0 space-y-6">
          {contenido[p.clave]}
        </TabsContent>
      ))}
    </Tabs>
  );
}
