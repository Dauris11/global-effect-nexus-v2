"use client";

import { createContext, useContext, useId, useLayoutEffect, useRef, useState } from "react";

import { BarraPasos, BotonAtras, BotonSiguiente, contarCampos, MAX_CAMPOS_SIN_PASOS, RevisionPasos, usePasos, type EstadoPasos, type Paso } from "@/components/ui/pasos-formulario";
import { clasesDeClave } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

const Pasos = createContext<EstadoPasos | null>(null);

/**
 * Formulario largo en secciones: cada `PasoFormulario` es un paso y al final se revisa todo antes de guardar
 * (docs/ux-rules.md §7, 23 dic 2026). Uno corto, o con una sola sección, se enseña entero. No hay interruptor de modo.
 *
 * `pasos={false}`: todas las secciones a la vista, para una ficha de solo lectura.
 */
export function FormularioGuiado({ children, className, pasos: conPasos = true }: { children: React.ReactNode; className?: string; pasos?: boolean }) {
  const raiz = useRef<HTMLDivElement>(null);
  const [pasos, setPasos] = useState<Paso[]>([]);
  const estado = usePasos(pasos, (clave) => [...(raiz.current?.querySelectorAll<HTMLElement>("[data-paso]") ?? [])].filter((e) => e.dataset.paso === clave));

  // En cada pintado: una sección puede aparecer o irse según lo que se elija (un fondo restringido pide más datos).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sin dependencias a propósito; solo guarda si cambió
  useLayoutEffect(() => {
    const secciones = [...(raiz.current?.querySelectorAll<HTMLElement>("[data-paso]") ?? [])];
    const largo = conPasos && secciones.length > 1 && secciones.reduce((n, s) => n + contarCampos(s), 0) > MAX_CAMPOS_SIN_PASOS;
    const nuevos = largo ? secciones.map((s) => ({ clave: s.dataset.paso!, titulo: s.getAttribute("aria-label") ?? "" })) : [];

    setPasos((previos) => (JSON.stringify(previos) === JSON.stringify(nuevos) ? previos : nuevos));
  });

  return (
    <Pasos.Provider value={estado}>
      <div ref={raiz} onInvalidCapture={estado.alInvalidar} onKeyDown={estado.alTeclear} className={cn("space-y-5", className)}>
        {estado.guiado && <BarraPasos estado={estado} />}
        {children}
      </div>
    </Pasos.Provider>
  );
}

/**
 * Sección de un formulario largo (dic 2026, estilo cálido): tarjeta suave con una barra en el tono de la sección, fijo
 * según su título. Oculta sigue montada: sus campos viajan al guardar.
 */
export function PasoFormulario({ titulo, children, className }: { titulo: string; children: React.ReactNode; className?: string }) {
  const estado = useContext(Pasos);
  const clave = useId();
  const color = clasesDeClave(titulo);
  const oculto = Boolean(estado?.guiado && estado.pasos[estado.actual]?.clave !== clave);

  return (
    <section aria-label={titulo} data-paso={clave} hidden={oculto} className={cn("space-y-4 rounded-card border border-linea bg-card p-4 sm:p-5", className)}>
      <h3 className="flex items-center gap-2.5 text-[15px] font-bold text-tinta">
        <span aria-hidden className={cn("h-5 w-1.5 rounded-full", color.solido)} />
        {titulo}
      </h3>
      {children}
    </section>
  );
}

/** Los botones de guardar salen al llegar a la revisión; antes, Atrás y Siguiente. */
export function AccionesFormulario({ children }: { children: React.ReactNode; className?: string }) {
  const estado = useContext(Pasos);

  if (!estado?.guiado) return <>{children}</>;

  return (
    <>
      {estado.enRevision && <RevisionPasos estado={estado} />}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {estado.actual > 0 && <BotonAtras estado={estado} />}
        {estado.enRevision ? children : <BotonSiguiente estado={estado} />}
      </div>
    </>
  );
}
