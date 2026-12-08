"use client";

import { useRef, useState } from "react";
import { Bold, Code, Eye, Heading2, Italic, Link2, List, ListOrdered, Pencil, Quote } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Textarea } from "@/components/ui/textarea";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import { cn } from "@/lib/utils";

/**
 * Editor de texto con barra de formato: negrita, cursiva, título, listas, cita, código y enlace, con
 * pestaña de vista previa. Escribe Markdown en un `textarea` normal, así que funciona sin JavaScript extra,
 * se envía en un formulario como cualquier campo (`name`) y se pinta con `TextoConFormato` (sin HTML crudo).
 *
 * Controlado o no: con `value`/`onChange` lo maneja quien lo usa; sin ellos guarda su propio estado.
 */
type Accion = { clave: string; icono: typeof Bold; antes: string; despues: string; muestra: "text" | "title" | "item" | "quote" | "code" | "link"; linea?: boolean };

const ACCIONES: Accion[] = [
  { clave: "bold", icono: Bold, antes: "**", despues: "**", muestra: "text" },
  { clave: "italic", icono: Italic, antes: "_", despues: "_", muestra: "text" },
  { clave: "heading", icono: Heading2, antes: "## ", despues: "", muestra: "title", linea: true },
  { clave: "bullets", icono: List, antes: "- ", despues: "", muestra: "item", linea: true },
  { clave: "numbers", icono: ListOrdered, antes: "1. ", despues: "", muestra: "item", linea: true },
  { clave: "quote", icono: Quote, antes: "> ", despues: "", muestra: "quote", linea: true },
  { clave: "code", icono: Code, antes: "`", despues: "`", muestra: "code" },
  { clave: "link", icono: Link2, antes: "[", despues: "](https://)", muestra: "link" },
];

export function EditorMarkdown({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  rows = 6,
  maxLength,
  placeholder,
  disabled,
  "aria-describedby": describedBy,
}: {
  id: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (valor: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
  "aria-describedby"?: string;
}) {
  const t = useTranslations("editor");
  const area = useRef<HTMLTextAreaElement>(null);
  const [interno, setInterno] = useState(defaultValue);
  const [vista, setVista] = useState(false);
  const texto = value ?? interno;

  const cambiar = (nuevo: string) => {
    const recortado = maxLength ? nuevo.slice(0, maxLength) : nuevo;

    if (value === undefined) setInterno(recortado);
    onChange?.(recortado);
  };

  const aplicar = (accion: Accion) => {
    const el = area.current;

    if (!el) return;
    const { selectionStart: ini, selectionEnd: fin } = el;
    const seleccion = texto.slice(ini, fin);
    const { antes, despues, linea } = accion;
    // Sin selección se inserta una muestra («texto», «Título»…) ya seleccionada, lista para sobrescribir.
    const contenido = seleccion || t(`sample.${accion.muestra}`);
    // Las marcas de línea (título, lista, cita) van al principio de la línea, no en medio de una frase.
    const prefijo = linea && ini > 0 && texto[ini - 1] !== "\n" ? "\n" : "";
    const nuevo = texto.slice(0, ini) + prefijo + antes + contenido + despues + texto.slice(fin);

    cambiar(nuevo);
    requestAnimationFrame(() => {
      el.focus();
      const inicioSel = ini + prefijo.length + antes.length;

      el.setSelectionRange(inicioSel, inicioSel + contenido.length);
    });
  };

  return (
    <div className={cn("overflow-hidden rounded-control border border-linea-fuerte bg-card focus-within:ring-2 focus-within:ring-ring", disabled && "opacity-60")}>
      <div role="toolbar" aria-label={t("toolbar")} aria-controls={id} className="flex flex-wrap items-center gap-0.5 border-b border-linea px-1.5 py-1">
        {ACCIONES.map((a) => (
          <button
            key={a.clave}
            type="button"
            onClick={() => aplicar(a)}
            disabled={disabled || vista}
            aria-label={t(a.clave)}
            title={t(a.clave)}
            className="flex size-9 items-center justify-center rounded-control text-tinta-2 transicion-control hover:bg-muted hover:text-tinta disabled:opacity-40"
          >
            <a.icono aria-hidden className="size-4" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => setVista((v) => !v)}
          aria-pressed={vista}
          className="text-label ml-auto flex h-9 items-center gap-1.5 rounded-control px-2.5 text-tinta-2 transicion-control hover:bg-muted hover:text-tinta"
        >
          {vista ? <Pencil aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
          {vista ? t("write") : t("preview")}
        </button>
      </div>

      {vista ? (
        <div className="min-h-32 px-3 py-2.5">
          {texto.trim() ? <TextoConFormato texto={texto} /> : <p className="text-meta">{t("empty")}</p>}
        </div>
      ) : null}
      {/* El campo sigue en el formulario durante la vista previa (oculto), para que se envíe igual. */}
      <Textarea
        ref={area}
        id={id}
        name={name}
        rows={rows}
        value={texto}
        onChange={(e) => cambiar(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        aria-describedby={describedBy}
        className={cn("rounded-none border-0 shadow-none focus-visible:ring-0", vista && "hidden")}
      />
      {maxLength && texto.length > maxLength * 0.8 && (
        <p className="text-meta px-3 pb-1.5 text-right tabular-nums">
          {texto.length} / {maxLength}
        </p>
      )}
    </div>
  );
}
