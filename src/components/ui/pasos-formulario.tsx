"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Pencil } from "@/components/ui/icon";
import { fechaCorta } from "@/lib/fechas";
import { cn } from "@/lib/utils";

/**
 * Motor de los formularios largos (23 dic 2026): un paso a la vez y una revisión antes de guardar. Lo usan
 * `SidePanelForm` (reparte solo sus campos) y `FormularioGuiado` (una sección por paso).
 *
 * Los pasos que no se ven se OCULTAN, no se desmontan: sus campos siguen viajando en el FormData. La revisión se lee
 * del propio formulario, así cada pantalla no tiene que describir sus campos dos veces.
 */

/** Hasta aquí el formulario cabe de una vez; con más campos va por pasos. */
export const MAX_CAMPOS_SIN_PASOS = 6;

export type Paso = { clave: string; titulo: string };
type CampoLeido = { etiqueta: string; valor: string; esFecha: boolean };
type Resumen = Paso & { campos: CampoLeido[] };

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const CONTROLES = "input:not([type=hidden]),select,textarea,button[role=combobox],button[role=switch],button[role=checkbox]";

/** Los campos que la persona ve en ese paso (sin los espejos ocultos de Radix ni lo plegado dentro del paso). */
function controles(raiz: HTMLElement): HTMLElement[] {
  return [...raiz.querySelectorAll<HTMLElement>(CONTROLES)].filter((c) => {
    if (c.getAttribute("aria-hidden") === "true") return false;
    const oculto = c.closest("[hidden]");

    // Un campo de archivo esconde su <input> a propósito; un paso oculto contiene a la raíz o es la raíz.
    return !oculto || oculto === c || oculto.contains(raiz);
  });
}

/** Un grupo de opciones (radios o casillas con el mismo nombre) cuenta como un campo. */
export function contarCampos(raiz: HTMLElement): number {
  const grupos = new Set<string>();
  let n = 0;

  for (const c of controles(raiz)) {
    const tipo = c.getAttribute("type");
    const nombre = c.getAttribute("name");

    if ((tipo === "radio" || tipo === "checkbox") && nombre) grupos.add(nombre);
    else n++;
  }

  return n + grupos.size;
}

const limpiar = (texto: string | null | undefined) => (texto ?? "").replace(/\s+/g, " ").replace(/\s*\*\s*$/, "").trim();

function etiquetaDe(c: HTMLElement): string {
  const propia = (c as HTMLInputElement).labels?.[0]?.textContent;

  if (limpiar(propia)) return limpiar(propia);
  const aria = c.getAttribute("aria-labelledby");

  if (aria) return limpiar(aria.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "));
  if (c.getAttribute("aria-label")) return limpiar(c.getAttribute("aria-label"));
  // Muchos `Label` van junto a su campo sin `htmlFor`: vale el que comparte contenedor.
  for (let padre = c.parentElement, i = 0; padre && i < 3; padre = padre.parentElement, i++) {
    const cercana = padre.querySelector(":scope > label, :scope > legend");

    if (cercana) return limpiar(cercana.textContent);
  }

  return "";
}

function leerCampos(raiz: HTMLElement, siNo: { si: string; no: string }): CampoLeido[] {
  const campos: CampoLeido[] = [];
  const opciones = new Map<string, CampoLeido>();

  for (const c of controles(raiz)) {
    const tipo = c.getAttribute("type");
    const etiqueta = etiquetaDe(c);

    if (tipo === "radio" || (tipo === "checkbox" && (c as HTMLInputElement).form?.querySelectorAll(`[type=checkbox][name="${CSS.escape((c as HTMLInputElement).name)}"]`).length! > 1)) {
      const { name, checked } = c as HTMLInputElement;
      let grupo = opciones.get(name);

      if (!grupo) {
        grupo = { etiqueta: limpiar(c.closest("fieldset")?.querySelector("legend")?.textContent) || limpiar(c.closest("[role=radiogroup],[role=group]")?.getAttribute("aria-label")), valor: "", esFecha: false };
        opciones.set(name, grupo);
        campos.push(grupo);
      }
      if (checked) grupo.valor = [grupo.valor, etiqueta].filter(Boolean).join(", ");
      continue;
    }

    let valor = "";

    if (tipo === "file") valor = [...(c.closest("[data-campo-archivo]")?.querySelectorAll("[data-archivo]") ?? [])].map((a) => a.getAttribute("data-archivo")).join(", ") || [...((c as HTMLInputElement).files ?? [])].map((f) => f.name).join(", ");
    else if (tipo === "checkbox") valor = (c as HTMLInputElement).checked ? siNo.si : siNo.no;
    else if (c instanceof HTMLButtonElement) valor = c.hasAttribute("aria-checked") ? (c.getAttribute("aria-checked") === "true" ? siNo.si : siNo.no) : c.hasAttribute("data-placeholder") ? "" : limpiar(c.textContent);
    else if (c instanceof HTMLSelectElement) valor = c.value ? [...c.selectedOptions].map((o) => limpiar(o.textContent)).join(", ") : "";
    else if (tipo === "password") valor = (c as HTMLInputElement).value ? "••••••" : "";
    else valor = (c as Control).value.trim();

    if (etiqueta) campos.push({ etiqueta, valor, esFecha: tipo === "date" });
  }

  return campos.filter((c) => c.etiqueta);
}

/** `elementos`: los nodos del DOM que forman un paso. Con menos de dos pasos el formulario se queda entero. */
export function usePasos(pasos: readonly Paso[], elementos: (clave: string) => HTMLElement[]) {
  const t = useTranslations("appUi.pasos");
  const [indice, setIndice] = useState(0);
  const [falta, setFalta] = useState(false);
  const [resumen, setResumen] = useState<Resumen[]>([]);
  const guiado = pasos.length > 1;
  const actual = Math.min(indice, pasos.length);
  const enRevision = guiado && actual === pasos.length;

  const invalido = (i: number) =>
    elementos(pasos[i].clave)
      .flatMap((e) => [...e.querySelectorAll<Control>("input,select,textarea")])
      .find((c) => c.willValidate && !c.validity.valid);

  /** Hacia atrás siempre; hacia delante, solo si lo obligatorio de cada paso intermedio está completo. */
  const ir = (destino: number) => {
    for (let i = actual; i < destino && i < pasos.length; i++) {
      const malo = invalido(i);

      if (malo) {
        setIndice(i);
        setFalta(true);
        // El navegador solo enseña su aviso en un campo visible: se espera a que el paso se pinte.
        requestAnimationFrame(() => malo.reportValidity());

        return;
      }
    }
    if (destino === pasos.length) setResumen(pasos.map((p) => ({ ...p, campos: elementos(p.clave).flatMap((e) => leerCampos(e, { si: t("si"), no: t("no") })) })));
    setFalta(false);
    setIndice(destino);
  };

  return {
    guiado,
    actual,
    enRevision,
    falta,
    resumen,
    pasos,
    ir,
    /** Al volver del servidor: si el formulario se vació (se guardó y sigue abierto para otro), se empieza de nuevo. */
    alTerminarEnvio: () => {
      if (!enRevision) return;
      const conAviso = pasos.findIndex((p) => elementos(p.clave).some((e) => e.querySelector("[role=alert]")));

      if (conAviso >= 0) setIndice(conAviso);
      else if (invalido(0)) setIndice(0);
    },
    /** Lo obligatorio que falte en un paso oculto no se puede enfocar y el envío se quedaría mudo: se abre ese paso. */
    alInvalidar: (e: React.FormEvent) => {
      if (!guiado) return;
      const i = pasos.findIndex((p) => elementos(p.clave).some((el) => el.contains(e.target as Node)));

      if (i >= 0 && i !== actual) {
        setIndice(i);
        setFalta(true);
      }
    },
    /** Intro en un campo avanza de paso; sin esto enviaría el formulario a medias. */
    alTeclear: (e: React.KeyboardEvent) => {
      const o = e.target as HTMLElement;

      if (!guiado || enRevision || e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing) return;
      if (!(o instanceof HTMLInputElement) || o.getAttribute("role") === "combobox" || ["checkbox", "radio", "file", "button", "submit"].includes(o.type)) return;
      e.preventDefault();
      ir(actual + 1);
    },
  };
}

export type EstadoPasos = ReturnType<typeof usePasos>;

/** Dónde va la persona. Cada tramo se pulsa para saltar a ese paso (o a la revisión, al editar algo ya lleno). */
export function BarraPasos({ estado }: { estado: EstadoPasos }) {
  const t = useTranslations("appUi.pasos");
  const { pasos, actual, enRevision, falta, ir } = estado;
  const titulo = useRef<HTMLParagraphElement>(null);
  const anterior = useRef(actual);

  // Al cambiar de paso el foco va al título: el lector de pantalla lo anuncia y la vista vuelve arriba.
  useEffect(() => {
    if (anterior.current !== actual && !falta) titulo.current?.focus();
    anterior.current = actual;
  }, [actual, falta]);

  return (
    <div className="space-y-2">
      <p ref={titulo} tabIndex={-1} className="text-label scroll-mt-24 font-semibold text-tinta outline-none">
        {enRevision ? t("revisa") : t("paso", { n: actual + 1, total: pasos.length })}
        {!enRevision && pasos[actual]?.titulo ? <span className="font-normal text-tinta-2"> · {pasos[actual].titulo}</span> : null}
      </p>
      <ol className="flex gap-1.5">
        {[...pasos, { clave: "revision", titulo: t("revision") }].map((p, i) => (
          <li key={p.clave} className="flex-1">
            <button
              type="button"
              onClick={() => ir(i)}
              aria-current={i === actual ? "step" : undefined}
              aria-label={i === pasos.length ? t("revision") : t("irA", { n: i + 1, titulo: p.titulo })}
              className="group flex h-6 w-full items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className={cn("h-1.5 w-full rounded-full transition-colors", i <= actual ? "bg-marca-500" : "bg-linea group-hover:bg-linea-fuerte")} />
            </button>
          </li>
        ))}
      </ol>
      {falta && (
        <p role="alert" className="text-label text-status-danger-fg">
          {t("falta")}
        </p>
      )}
    </div>
  );
}

/** Lo que se va a guardar, con un «Cambiar» por sección. */
export function RevisionPasos({ estado }: { estado: EstadoPasos }) {
  const t = useTranslations("appUi.pasos");
  const idioma = useLocale() === "en" ? "en" : "es";

  return (
    <div className="space-y-4">
      {estado.resumen.map((s, i) => (
        <section key={s.clave} aria-label={s.titulo || t("pasoN", { n: i + 1 })} className="rounded-card border border-linea bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-bold text-tinta">{s.titulo || t("pasoN", { n: i + 1 })}</h3>
            <Button type="button" variant="ghost" size="sm" onClick={() => estado.ir(i)}>
              <Pencil aria-hidden />
              {t("cambiar")}
            </Button>
          </div>
          <dl className="divide-y divide-linea">
            {s.campos.map((c, j) => (
              <div key={j} className="grid gap-0.5 py-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                <dt className="text-label text-tinta-2">{c.etiqueta}</dt>
                <dd className={cn("text-sm break-words whitespace-pre-line", c.valor ? "text-tinta" : "text-tinta-3")}>{!c.valor ? t("vacio") : c.esFecha ? fechaCorta(c.valor, idioma) : c.valor}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

export function BotonAtras({ estado }: { estado: EstadoPasos }) {
  const t = useTranslations("appUi.pasos");

  return (
    <Button type="button" variant="outline" onClick={() => estado.ir(estado.actual - 1)}>
      <ArrowLeft aria-hidden />
      {t("atras")}
    </Button>
  );
}

export function BotonSiguiente({ estado }: { estado: EstadoPasos }) {
  const t = useTranslations("appUi.pasos");

  return (
    <Button type="button" onClick={() => estado.ir(estado.actual + 1)}>
      {estado.actual === estado.pasos.length - 1 ? t("revisar") : t("siguiente")}
      <ArrowRight aria-hidden />
    </Button>
  );
}
