"use client";

import { Search, SlidersHorizontal, X } from "@/components/ui/icon";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { usePathname, useRouter } from "@/i18n/navigation";
import { CLASES_TOKEN, esEstadoConocido, tokenDeEstado } from "@/lib/status-map";
import { cn } from "@/lib/utils";

/** Un chip filtra por UN parámetro de la URL; chips de parámetros distintos se pueden combinar. */
export type ChipEstado = { value: string; label: string; count?: number; param?: string; status?: string };

/** Un selector de «Más filtros» (universidad, período, orden…). Escribe en la URL al cambiar. */
export type SelectorFiltro = {
  param: string;
  label: string;
  /** Texto de «sin filtro» (p. ej. «Todas las universidades»). */
  todos: string;
  opciones: readonly { value: string; label: string }[];
  /** Se pinta junto al buscador aunque haya otros selectores: el filtro que más se usa no va escondido. */
  enLinea?: boolean;
};

const RETARDO_BUSQUEDA_MS = 250;

/**
 * Barra de filtros en vivo (docs/ux-rules.md §4): buscador, chips de estado con conteo
 * («Activos 6») y «Más filtros» en un popover. Todo cambia al instante —la búsqueda con
 * 250 ms de retardo— y vive en la URL, así que un enlace filtrado se comparte. No hay
 * botón «Aplicar». Debe ir dentro de un `<Suspense>` (usa `useSearchParams`).
 *
 * El conteo de cada chip lo calcula quien llama (es dato de servidor); aquí solo se pinta.
 */
export function FilterBar({
  chips,
  totalChips,
  chipParam = "estado",
  searchParam = "q",
  placeholder,
  selectores,
  moreFilters,
  porDefecto,
  mostrarActivos = false,
  enUnaFila = false,
  className,
}: {
  /** Pinta cada selector puesto como una pastilla «Universidad: UCATECI ×» que se quita sola. */
  mostrarActivos?: boolean;
  /** Todos los selectores a la vista, del mismo ancho y en la fila del buscador; su nombre lo dice la primera opción. */
  enUnaFila?: boolean;
  chips?: readonly ChipEstado[];
  /** Número que lleva el chip «Todos» (el total sin filtrar). */
  totalChips?: number;
  /** Parámetro de los chips que no traen el suyo. */
  chipParam?: string;
  searchParam?: string;
  placeholder?: string;
  /** Selectores del popover «Más filtros»; el número del botón sale de cuántos están puestos. */
  selectores?: readonly SelectorFiltro[];
  /** Contenido libre adicional del popover; debe escribir en la URL por su cuenta. */
  moreFilters?: React.ReactNode;
  /**
   * Valor del chip que rige cuando la URL no trae ninguno (p. ej. «Por atender» en una bandeja).
   * Con él NO se pinta «Todos»: el estado sin parámetro ya es ese chip, y dos «por defecto» confundirían.
   */
  porDefecto?: string;
  className?: string;
}) {
  const t = useTranslations("appUi");
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();
  const [texto, setTexto] = useState(parametros.get(searchParam) ?? "");
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const paramDe = (c: ChipEstado) => c.param ?? chipParam;
  const paramsChips = [...new Set((chips ?? []).map(paramDe))];
  const hayChipActivo = paramsChips.some((p) => parametros.get(p));
  const moreActive = (selectores ?? []).filter((x) => parametros.get(x.param)).length;

  // Lo último ESCRITO, no lo que ya navegó: con dos filtros seguidos, el segundo partía de la URL vieja y borraba el primero.
  const ultimos = useRef(parametros.toString());

  useEffect(() => {
    ultimos.current = parametros.toString();
  }, [parametros]);

  const escribir = (clave: string, valor: string, quitar: readonly string[] = []) => {
    const nuevos = new URLSearchParams(ultimos.current);

    for (const q of quitar) nuevos.delete(q);
    if (valor) nuevos.set(clave, valor);
    else nuevos.delete(clave);
    // Cambiar un filtro vuelve a la primera página.
    nuevos.delete("pagina");
    ultimos.current = nuevos.toString();
    router.replace(`${pathname}${nuevos.size ? `?${nuevos}` : ""}`, { scroll: false });
  };

  // Búsqueda con retardo: se escribe en la URL 250 ms después de la última tecla.
  useEffect(() => {
    if (texto === (parametros.get(searchParam) ?? "")) return;

    const espera = setTimeout(() => escribir(searchParam, texto.trim()), RETARDO_BUSQUEDA_MS);

    return () => clearTimeout(espera);
    // `escribir` cambia con cada render y no debe reiniciar el temporizador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);

  useEffect(() => {
    if (!abierto) return;

    const fuera = (e: MouseEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    };
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);

    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  // Un solo selector no justifica un panel: se pinta en línea junto al buscador («Tipo: Todos»).
  // Con 2 o más, o con contenido libre, sigue el panel «Más filtros».
  const marcados = (selectores ?? []).filter((x) => enUnaFila || x.enLinea);
  const enPanel = (selectores ?? []).filter((x) => !enUnaFila && !x.enLinea);
  const enLineaUnico = enPanel.length === 1 && !moreFilters ? enPanel[0] : null;
  const delPanel = enLineaUnico ? [] : enPanel;
  const enLineaTodos = [...marcados, ...(enLineaUnico ? [enLineaUnico] : [])];
  const enPanelActivos = delPanel.filter((x) => parametros.get(x.param)).length;
  const activos = mostrarActivos ? (selectores ?? []).filter((x) => parametros.get(x.param)) : [];
  const hayFiltros = Boolean(texto || hayChipActivo || moreActive > 0);

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-tinta-3" />
          <Input
            type="search"
            aria-label={t("filterBar.searchLabel")}
            placeholder={placeholder ?? t("filterBar.search")}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="pl-10 text-sm"
          />
        </div>

        {/* En el teléfono, una rejilla de columnas iguales con el nombre encima: en línea, cada selector ocupaba su fila
            y con un ancho distinto. «Más filtros» se queda junto al buscador y la rejilla baja debajo. */}
        {enLineaTodos.length > 0 && (
        <div className={cn("grid w-full gap-2 max-sm:order-1 sm:contents", enLineaTodos.length > 1 && "grid-cols-2")}>
        {enLineaTodos.map((enLinea) => (
          <label key={enLinea.param} className={cn("text-label flex min-w-0 flex-col gap-1 sm:inline-flex sm:flex-row sm:items-center sm:gap-2", enUnaFila && "sm:min-w-40 sm:flex-1 max-sm:last:odd:col-span-2")}>
            <span className={cn("text-tinta-2", enUnaFila && "sm:sr-only")}>{enLinea.label}<span className="max-sm:hidden">:</span></span>
            <select
              value={parametros.get(enLinea.param) ?? ""}
              onChange={(e) => escribir(enLinea.param, e.target.value)}
              className={cn("campo w-full min-w-0 truncate", !enUnaFila && "sm:w-auto sm:max-w-56")}
            >
              <option value="">{enLinea.todos}</option>
              {enLinea.opciones.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
        ))}
        </div>
        )}

        {(delPanel.length > 0 || moreFilters) && (
          <div ref={contenedor} className="relative">
            <button
              type="button"
              aria-expanded={abierto}
              onClick={() => setAbierto((v) => !v)}
              className="text-label inline-flex h-9 items-center gap-2 rounded-full border border-linea-fuerte bg-background px-3 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              {t("filterBar.moreFilters")}
              {enPanelActivos > 0 && <span className="rounded-full bg-tinta px-1.5 text-xs text-background tabular-nums">{enPanelActivos}</span>}
            </button>
            {abierto && (
              <div className="absolute top-11 left-0 z-40 w-72 space-y-3 rounded-card border border-linea bg-popover p-4 shadow-elevada">
                {delPanel.map((x) => (
                  <label key={x.param} className="text-label block space-y-1.5">
                    {x.label}
                    <select
                      value={parametros.get(x.param) ?? ""}
                      onChange={(e) => escribir(x.param, e.target.value)}
                      className="campo w-full"
                    >
                      <option value="">{x.todos}</option>
                      {x.opciones.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                ))}
                {moreFilters}
              </div>
            )}
          </div>
        )}

        {hayFiltros && (
          <button
            type="button"
            onClick={() => {
              setTexto("");
              ultimos.current = "";
              router.replace(pathname, { scroll: false });
            }}
            className="text-label inline-flex h-9 items-center gap-1.5 rounded-control px-2 text-marca-700 hover:underline max-sm:order-2"
          >
            <X aria-hidden className="size-4" />
            {t("filterBar.clear")}
          </button>
        )}
      </div>

      {/* En el teléfono solo las de «Más filtros»: las demás ya se leen en su selector, justo encima. */}
      {activos.length > 0 && (
        <div className={cn("flex flex-wrap gap-2", activos.every((x) => enLineaTodos.includes(x)) && "max-sm:hidden")}>
          {activos.map((x) => {
            const valor = parametros.get(x.param) ?? "";
            // La etiqueta de la opción y no el valor crudo de la URL («en_riesgo» → «En riesgo»).
            const texto = `${x.label}: ${x.opciones.find((o) => o.value === valor)?.label ?? valor}`;

            return (
              <button
                key={x.param}
                type="button"
                onClick={() => escribir(x.param, "")}
                aria-label={t("filterBar.removeFilter", { label: texto })}
                className="text-label inline-flex h-[30px] items-center gap-1.5 rounded-full border border-tinta bg-tinta px-3 text-background transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {texto}
                <X aria-hidden className="size-4" />
              </button>
            );
          })}
        </div>
      )}

      {chips && chips.length > 0 && (
        <div role="group" // En el móvil, una línea que se desliza con el borde difuminado. En escritorio se
          // parten en dos filas: con el difuminado, «Suspendido» o «Aprobada» quedaban cortados y nadie
          // los encontraba (revisión de UX, dic 2026); una fila más de alto es el precio menor.
          className="sin-barra -mx-4 flex flex-nowrap gap-2 overflow-x-auto px-4 pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pr-0 md:[mask-image:none]">
          {[...(porDefecto === undefined ? [{ value: "", label: t("filterBar.all"), count: totalChips, param: undefined as string | undefined, status: undefined as string | undefined }] : []), ...chips].map((c) => {
            const esteActivo =
              c.value === ""
                ? !hayChipActivo
                : parametros.get(paramDe(c)) === c.value || (c.value === porDefecto && !parametros.get(paramDe(c)));
            const claveEstado = c.status ?? c.value;
            const esEstado = claveEstado !== "" && esEstadoConocido(claveEstado);
            const clasesEstado = esEstado ? CLASES_TOKEN[tokenDeEstado(claveEstado)] : null;

            return (
              <button
                key={`${paramDe(c)}-${c.value || "todos"}`}
                type="button"
                aria-pressed={esteActivo}
                data-chip
                data-active={esteActivo ? "" : undefined}
                // «Todos» quita todos los chips; un chip activo vuelve a apagarse al pulsarlo.
                onClick={() => (c.value === "" ? escribir(paramsChips[0] ?? chipParam, "", paramsChips) : escribir(paramDe(c), esteActivo ? "" : c.value))}
                className={cn(
                  "inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  clasesEstado
                    ? cn(
                        clasesEstado.pastilla,
                        esteActivo ? "font-semibold ring-2 ring-current/35 shadow-xs" : "hover:ring-1 hover:ring-current/35",
                      )
                    : esteActivo
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-linea-fuerte bg-background text-tinta-2 hover:border-tinta hover:text-tinta",
                )}
              >
                {clasesEstado && (
                  <span
                    aria-hidden
                    className={cn(esteActivo ? "size-2" : "size-1.5", "shrink-0 rounded-full bg-current", clasesEstado.icono)}
                  />
                )}
                {c.label}
                {c.count !== undefined && <span className="text-xs font-semibold tabular-nums">{c.count}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
