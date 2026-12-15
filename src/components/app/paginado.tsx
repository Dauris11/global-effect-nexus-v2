"use client";

import { Children, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/** Filas por página en todo el portal: caben en una pantalla de portátil sin perder el encabezado. */
export const POR_PAGINA = 25;

/**
 * Pagina lo que ya está en la página (dic 2026). Envuelve las filas de una tabla o los elementos de
 * una lista, vengan de un componente cliente o de uno de servidor (las filas viajan como `children`),
 * y muestra 25 a la vez. Con 25 o menos no dibuja nada más: una lista corta no necesita controles.
 *
 * Es para listas que ya llegan enteras al navegador (filtros en vivo, conteos del encabezado). Una
 * lista que puede crecer sin techo, como expedientes o el registro de actividad, se pagina en el
 * servidor con `?pagina=` y no pasa por aquí.
 *
 * `como` dice dónde va el control: «fila» lo pone en un `<tr>` al pie del `<tbody>`, «item» en un
 * `<li>` y «bloque» en un `<div>` que ocupa todo el ancho de una rejilla.
 */
export function Paginado({
  children,
  como = "fila",
  porPagina = POR_PAGINA,
}: {
  children: ReactNode;
  como?: "fila" | "item" | "bloque";
  porPagina?: number;
}) {
  const elementos = Children.toArray(children);
  const total = elementos.length;
  const [pagina, setPagina] = useState(1);
  const [totalVisto, setTotalVisto] = useState(total);
  const [imprimiendo, setImprimiendo] = useState(false);

  // Imprimir o guardar en PDF lee la pantalla: con 25 filas el papel saldría cortado. Antes de
  // imprimir se muestran todas (síncrono, o el navegador captura la página a medias) y después se
  // vuelve a la página en la que estaba.
  useEffect(() => {
    const antes = () => flushSync(() => setImprimiendo(true));
    const despues = () => setImprimiendo(false);
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", despues);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", despues);
    };
  }, []);

  // Un filtro que cambia el total vuelve a la página 1: quedarse en la 4 de una lista que ahora
  // tiene dos páginas mostraría una lista vacía.
  if (total !== totalVisto) {
    setTotalVisto(total);
    setPagina(1);
  }

  if (total <= porPagina || imprimiendo) return <>{elementos}</>;

  const ultima = Math.ceil(total / porPagina);
  const actual = Math.min(pagina, ultima);
  const desde = (actual - 1) * porPagina;
  const controles = (
    <ControlesPaginado
      actual={actual}
      ultima={ultima}
      desde={desde + 1}
      hasta={Math.min(desde + porPagina, total)}
      total={total}
      onCambiar={setPagina}
    />
  );

  return (
    <>
      {elementos.slice(desde, desde + porPagina)}
      {como === "fila" ? (
        <tr data-paginado className="hover:bg-transparent">
          <td colSpan={999} className="px-3 py-2">
            {controles}
          </td>
        </tr>
      ) : como === "item" ? (
        <li data-paginado className="col-span-full list-none">
          {controles}
        </li>
      ) : (
        <div data-paginado className="col-span-full">
          {controles}
        </div>
      )}
    </>
  );
}

function ControlesPaginado({
  actual,
  ultima,
  desde,
  hasta,
  total,
  onCambiar,
}: {
  actual: number;
  ultima: number;
  desde: number;
  hasta: number;
  total: number;
  onCambiar: (pagina: number) => void;
}) {
  const t = useTranslations("common.paginado");

  return (
    <nav aria-label={t("etiqueta")} className="flex items-center justify-between gap-3">
      {/* El rango y no «página 2 de 5»: dice cuántas filas hay sin hacer la cuenta. */}
      <p className="text-meta text-tinta-2 tabular-nums" aria-live="polite">
        {t("rango", { desde, hasta, total })}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className={cn("size-9 pointer-coarse:size-11")}
          aria-label={t("anterior")}
          disabled={actual <= 1}
          onClick={() => onCambiar(actual - 1)}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className={cn("size-9 pointer-coarse:size-11")}
          aria-label={t("siguiente")}
          disabled={actual >= ultima}
          onClick={() => onCambiar(actual + 1)}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
