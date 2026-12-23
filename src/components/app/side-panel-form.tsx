"use client";

import { ChevronDown, PenLine, type LucideIcon } from "@/components/ui/icon";
import { Children, Fragment, isValidElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { BarraPasos, BotonAtras, BotonSiguiente, contarCampos, MAX_CAMPOS_SIN_PASOS, RevisionPasos, usePasos, type Paso } from "@/components/ui/pasos-formulario";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { CLASES_TONO, tonoDeClave, type Tono } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

const MAX_CAMPOS_POR_PASO = 5;

/**
 * Formulario en una ventana al CENTRO (docs/ux-rules.md §6 y §7): encabezado, cuerpo con desplazamiento y pie fijo. En
 * el teléfono sube desde abajo. Conserva el nombre de cuando era un panel lateral para no tocar sus ~35 pantallas.
 *
 * Corto: lo obligatorio a la vista y lo opcional (`moreDetails`) plegado en «Más detalles». Largo (más de
 * `MAX_CAMPOS_SIN_PASOS` campos): se reparte solo en pasos, con «Más detalles» al final, y termina en una revisión.
 * Cada hijo directo es un bloque que no se parte: un solo componente con muchos campos no se puede repartir.
 *
 * Pasa `action` (acción de servidor) o `onSubmit`.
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
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent centrado className={className}>
        <Contenido {...{ open, title, description, moreDetails, submitLabel, submitIcon, secondaryAction, pending, action, onSubmit, Icono, tono }}>{children}</Contenido>
      </SheetContent>
    </Sheet>
  );
}

/** Los fragmentos se abren: sus hijos son los bloques que se reparten en pasos. */
function bloquesDe(nodo: React.ReactNode): React.ReactNode[] {
  return Children.toArray(nodo).flatMap((hijo): React.ReactNode[] => {
    if (!isValidElement<{ children?: React.ReactNode }>(hijo) || hijo.type !== Fragment) return [hijo];

    // La clave no depende de la posición: si un bloque de antes aparece o se va, los demás no se desmontan.
    return bloquesDe(hijo.props.children).map((b, i) => <Fragment key={`${hijo.key}${isValidElement(b) ? b.key : i}`}>{b}</Fragment>);
  });
}

/** Dentro de la ventana para que cada apertura empiece en el primer paso. */
function Contenido({
  open,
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
  Icono,
  tono,
}: Omit<React.ComponentProps<typeof SidePanelForm>, "icon" | "onOpenChange" | "className"> & { Icono: LucideIcon }) {
  const t = useTranslations("appUi");
  const [conDetalles, setConDetalles] = useState(false);
  const raiz = useRef<HTMLFormElement>(null);
  const detalles = useRef<HTMLDivElement>(null);
  const color = CLASES_TONO[tono ?? tonoDeClave(title)];
  const bloques = bloquesDe(children);
  const extras = bloquesDe(moreDetails);
  /** La página de cada bloque; `-1` = siempre a la vista (un aviso de error). Vacío: formulario corto. */
  const [paginas, setPaginas] = useState<number[]>([]);
  const nodos = () => [...(raiz.current?.querySelectorAll<HTMLElement>("[data-bloque]") ?? [])];
  const primeraExtra = paginas[bloques.length];
  const pasos: Paso[] = Array.from({ length: Math.max(-1, ...paginas) + 1 }, (_, i) => ({ clave: String(i), titulo: extras.length > 0 && i >= primeraExtra ? t("panel.moreDetails") : "" }));
  const estado = usePasos(pasos, (clave) => nodos().filter((_, i) => String(paginas[i]) === clave));
  const { guiado, enRevision } = estado;

  // En cada pintado: un campo puede aparecer o irse según lo elegido, y con él cambia el reparto.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sin dependencias a propósito; solo guarda si cambió
  useLayoutEffect(() => {
    const todos = nodos();
    const campos = todos.map(contarCampos);
    let nuevas: number[] = [];

    if (campos.reduce((a, b) => a + b, 0) > MAX_CAMPOS_SIN_PASOS) {
      let pagina = 0;
      let llevo = 0;

      nuevas = campos.map((n, i) => {
        if (n === 0 && todos[i].querySelector("[role=alert]")) return -1;
        // Lo opcional empieza su propio paso.
        if (llevo > 0 && (llevo + n > MAX_CAMPOS_POR_PASO || i === bloques.length)) {
          pagina++;
          llevo = 0;
        }
        llevo += n;

        return pagina;
      });
      if (pagina === 0) nuevas = [];
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se mide el DOM; solo cambia si cambia el reparto
    setPaginas((previas) => (previas.join() === nuevas.join() ? previas : nuevas));
  });

  const enviando = useRef(pending);

  useEffect(() => {
    if (enviando.current && !pending && open) estado.alTerminarEnvio();
    enviando.current = pending;
  });

  const bloque = (nodo: React.ReactNode, i: number) => (
    <div key={(isValidElement(nodo) && nodo.key) || i} data-bloque hidden={guiado && paginas[i] >= 0 && paginas[i] !== estado.actual} className="empty:hidden">
      {nodo}
    </div>
  );

  return (
        <form
          action={action}
          onSubmit={onSubmit}
          // Un campo plegado que no pasa la validación del navegador no se puede enfocar y el envío
          // se queda mudo: se despliega «Más detalles» para que la persona vea qué falta.
          ref={raiz}
          onKeyDown={estado.alTeclear}
          onInvalidCapture={(e) => {
            estado.alInvalidar(e);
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
            {guiado && <BarraPasos estado={estado} />}
            {bloques.map(bloque)}
            {extras.length > 0 && (
              <div className={guiado ? undefined : "pt-1"}>
                {!guiado && (
                  <button
                    type="button"
                    aria-expanded={conDetalles}
                    onClick={() => setConDetalles((v) => !v)}
                    className="text-label mb-4 flex w-full items-center justify-between rounded-full border border-dashed border-linea-fuerte px-4 py-2.5 font-semibold text-tinta-2 transition-colors hover:border-marca-500 hover:text-marca-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {t("panel.moreDetails")}
                    <ChevronDown aria-hidden className={cn("size-4 transition-transform duration-(--duracion-rapida)", conDetalles && "rotate-180")} />
                  </button>
                )}
                {/* Plegado se OCULTA, no se desmonta: desmontado, sus campos no viajaban en el FormData y
                    editar sin desplegar vaciaba en la base lo que no se veía (descripción, fechas, estado…). */}
                <div ref={detalles} hidden={!guiado && !conDetalles} className="space-y-5">
                  {extras.map((b, i) => bloque(b, bloques.length + i))}
                </div>
              </div>
            )}
            {enRevision && <RevisionPasos estado={estado} />}
          </div>

          <footer className="flex flex-wrap justify-end gap-2 border-t border-linea bg-surface-2 px-6 py-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetClose asChild>
              <Button type="button" variant="ghost">
                {t("panel.cancel")}
              </Button>
            </SheetClose>
            {guiado && estado.actual > 0 && <BotonAtras estado={estado} />}
            {guiado && !enRevision ? (
              <BotonSiguiente estado={estado} />
            ) : (
              <>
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
              </>
            )}
          </footer>
        </form>
  );
}
