"use client";

import * as Popover from "@radix-ui/react-popover";
import { useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "@/components/ui/icon";
import { claveDia } from "@/lib/fechas";
import { cn } from "@/lib/utils";

/**
 * Selector de fecha y hora del portal (dic 2026). El calendario del navegador no se puede pintar con la marca, así
 * que `Input` delega aquí `type="date" | "time" | "datetime-local" | "month"`.
 *
 * El campo NATIVO se conserva (nombre, `required`, `min`/`max`, `onChange`, limpiar el formulario, teclear la fecha):
 * solo se le esconde el botón del navegador y se le pone el nuestro, que abre un calendario con la UI del portal.
 * Al elegir, se escribe en el campo nativo y se dispara `input`/`change`, así que React y cualquier formulario se
 * enteran como si la persona lo hubiera tecleado. Va en un Popover de Radix para convivir con diálogos y paneles.
 */

export type TipoFecha = "date" | "time" | "datetime-local" | "month";

// Lo que da forma al contenedor (ancho, margen, posición en una rejilla) no puede quedarse en el campo de dentro.
const DEL_CONTENEDOR = /^(w-|max-w-|min-w-|flex-|basis-|grow|shrink|m[trblxy]?-|-m[trblxy]?-|col-|row-|self-|justify-self-|order-)/;

const pad = (n: number) => String(n).padStart(2, "0");

function escribir(campo: HTMLInputElement | null, valor: string) {
  if (!campo) return;
  // El setter del prototipo: asignar `campo.value` a secas no le avisa a React.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(campo, valor);
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  campo.dispatchEvent(new Event("change", { bubbles: true }));
}

export function CampoFechaHora({ type, className, ref, ...props }: React.ComponentProps<"input"> & { type: TipoFecha }) {
  const t = useTranslations("common.selectorFecha");
  const campo = useRef<HTMLInputElement | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState("");

  const clases = (className ?? "").split(/\s+/).filter(Boolean);
  const contenedor = clases.filter((c) => DEL_CONTENEDOR.test(c.replace(/^[a-z0-9]+:/, ""))).join(" ");
  const propias = clases.filter((c) => !DEL_CONTENEDOR.test(c.replace(/^[a-z0-9]+:/, ""))).join(" ");

  const abrir = (v: boolean) => {
    if (v) setValor(campo.current?.value ?? "");
    setAbierto(v);
  };

  const elegir = (v: string, cerrar = true) => {
    escribir(campo.current, v);
    setValor(v);
    if (cerrar) setAbierto(false);
  };

  const Icono = type === "time" ? Clock : CalendarDays;

  return (
    <Popover.Root open={abierto} onOpenChange={abrir}>
      <Popover.Anchor asChild>
        <div className={cn("relative w-full", contenedor)}>
          <input
            {...props}
            type={type}
            data-campo-fecha=""
            ref={(el) => {
              campo.current = el;
              if (typeof ref === "function") ref(el);
              else if (ref) ref.current = el;
            }}
            onMouseDown={(e) => {
              props.onMouseDown?.(e);
              // En el teléfono el campo entero abre el selector del portal (no el del sistema).
              if (!props.disabled && !props.readOnly && window.matchMedia("(pointer: coarse)").matches) {
                e.preventDefault();
                abrir(true);
              }
            }}
            onKeyDown={(e) => {
              props.onKeyDown?.(e);
              if (e.altKey && e.key === "ArrowDown") {
                e.preventDefault();
                abrir(true);
              }
            }}
            className={cn(
              "border-linea-fuerte placeholder:text-tinta-3 flex h-10 w-full min-w-0 rounded-[12px] border bg-campo hover:bg-campo-hover py-2 pr-11 pl-4 text-base text-tinta tabular-nums outline-none transition-[color,box-shadow,border-color] pointer-coarse:h-11 sm:text-[15px]",
              "focus-visible:border-marca-500 focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-marca-100",
              "disabled:cursor-not-allowed disabled:opacity-50",
              "aria-invalid:border-status-danger aria-invalid:ring-[3px] aria-invalid:ring-status-danger-border",
              propias,
            )}
          />
          <Popover.Trigger asChild disabled={props.disabled || props.readOnly}>
            <button
              type="button"
              aria-label={t(type === "time" ? "abrirHora" : "abrirFecha")}
              className="text-tinta-2 hover:text-marca-600 hover:bg-muted focus-visible:ring-ring absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40"
            >
              <Icono className="size-4" />
            </button>
          </Popover.Trigger>
        </div>
      </Popover.Anchor>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="bg-card border-linea shadow-elevada z-[90] rounded-card border p-3 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {type === "date" && (
            <Calendario valor={valor} min={props.min as string} max={props.max as string} alElegir={(f) => elegir(f)} />
          )}
          {type === "month" && <SelectorMes valor={valor} alElegir={(m) => elegir(m)} />}
          {type === "time" && (
            <SelectorHora valor={valor} paso={Number(props.step) || 300} alElegir={(h, cerrar) => elegir(h, cerrar)} />
          )}
          {type === "datetime-local" && (
            <div className="flex flex-col gap-3 sm:flex-row">
              <Calendario
                valor={valor.slice(0, 10)}
                min={(props.min as string)?.slice(0, 10)}
                max={(props.max as string)?.slice(0, 10)}
                alElegir={(f) => elegir(`${f}T${valor.slice(11, 16) || "08:00"}`, false)}
                sinPie
              />
              <SelectorHora
                valor={valor.slice(11, 16)}
                paso={Number(props.step) || 300}
                alElegir={(h, cerrar) => elegir(`${valor.slice(0, 10) || claveDia()}T${h}`, cerrar)}
              />
            </div>
          )}
          {type !== "date" && type !== "month" && (
            <div className="border-linea mt-3 flex justify-between border-t pt-2">
              <BotonPie onClick={() => elegir("")}>{t("borrar")}</BotonPie>
              <BotonPie onClick={() => setAbierto(false)} fuerte>
                {t("listo")}
              </BotonPie>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function BotonPie({ children, onClick, fuerte }: { children: React.ReactNode; onClick: () => void; fuerte?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-label focus-visible:ring-ring rounded-control px-2.5 py-1.5 font-semibold outline-none hover:bg-muted focus-visible:ring-2",
        fuerte ? "text-marca-600" : "text-tinta-2",
      )}
    >
      {children}
    </button>
  );
}

// ── Calendario ───────────────────────────────────────────────────────────────

function Calendario({
  valor,
  min,
  max,
  alElegir,
  sinPie,
}: {
  valor: string;
  min?: string;
  max?: string;
  alElegir: (fecha: string) => void;
  sinPie?: boolean;
}) {
  const t = useTranslations("common.selectorFecha");
  const idioma = useLocale();
  const hoy = claveDia();
  const inicial = /^\d{4}-\d{2}/.test(valor) ? valor : hoy;
  const [anio, setAnio] = useState(Number(inicial.slice(0, 4)));
  const [mes, setMes] = useState(Number(inicial.slice(5, 7)) - 1);
  const [vista, setVista] = useState<"dias" | "meses" | "anios">("dias");

  const nombreMes = useMemo(() => new Intl.DateTimeFormat(idioma, { month: "long", year: "numeric", timeZone: "UTC" }), [idioma]);
  const corto = useMemo(() => new Intl.DateTimeFormat(idioma, { month: "short", timeZone: "UTC" }), [idioma]);
  // La semana empieza el lunes, como en la República Dominicana; 2024-01-01 fue lunes.
  const diasSemana = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(idioma, { weekday: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)))),
    [idioma],
  );

  const fuera = (f: string) => Boolean((min && f < min) || (max && f > max));
  const mover = (delta: number) => {
    const d = new Date(Date.UTC(anio, mes + delta, 1));
    setAnio(d.getUTCFullYear());
    setMes(d.getUTCMonth());
  };

  const celdas = useMemo(() => {
    const primero = new Date(Date.UTC(anio, mes, 1));
    const desfase = (primero.getUTCDay() + 6) % 7;

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(anio, mes, 1 + i - desfase));

      return { clave: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, dia: d.getUTCDate(), delMes: d.getUTCMonth() === mes };
    });
  }, [anio, mes]);

  const cabecera = (titulo: string, alTitulo: () => void, atras: () => void, adelante: () => void) => (
    <div className="mb-2 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={alTitulo}
        className="text-body text-tinta focus-visible:ring-ring rounded-control px-2 py-1 font-semibold capitalize outline-none hover:bg-muted focus-visible:ring-2"
      >
        {titulo}
      </button>
      <div className="flex">
        <BotonIcono etiqueta={t("anterior")} onClick={atras}>
          <ChevronLeft className="size-4" />
        </BotonIcono>
        <BotonIcono etiqueta={t("siguiente")} onClick={adelante}>
          <ChevronRight className="size-4" />
        </BotonIcono>
      </div>
    </div>
  );

  return (
    <div className="w-[17.5rem]">
      {vista === "dias" && (
        <>
          {cabecera(nombreMes.format(new Date(Date.UTC(anio, mes, 1))), () => setVista("meses"), () => mover(-1), () => mover(1))}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {diasSemana.map((d, i) => (
              <span key={i} className="text-meta py-1 font-semibold uppercase">
                {d}
              </span>
            ))}
            {celdas.map((c) => {
              const elegido = c.clave === valor;
              const esHoy = c.clave === hoy;

              return (
                <button
                  key={c.clave}
                  type="button"
                  disabled={fuera(c.clave)}
                  onClick={() => alElegir(c.clave)}
                  aria-pressed={elegido}
                  aria-label={c.clave}
                  className={cn(
                    "focus-visible:ring-ring mx-auto flex size-9 items-center justify-center rounded-full text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-30",
                    elegido
                      ? "bg-marca-500 font-semibold text-white"
                      : cn("hover:bg-muted", c.delMes ? "text-tinta" : "text-tinta-3", esHoy && "ring-marca-300 font-semibold ring-1"),
                  )}
                >
                  {c.dia}
                </button>
              );
            })}
          </div>
        </>
      )}

      {vista === "meses" && (
        <>
          {cabecera(String(anio), () => setVista("anios"), () => setAnio(anio - 1), () => setAnio(anio + 1))}
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setMes(i);
                  setVista("dias");
                }}
                className={cn(
                  "text-label focus-visible:ring-ring h-10 rounded-control capitalize outline-none hover:bg-muted focus-visible:ring-2",
                  i === mes ? "bg-marca-50 text-marca-700 font-semibold" : "text-tinta",
                )}
              >
                {corto.format(new Date(Date.UTC(2024, i, 1)))}
              </button>
            ))}
          </div>
        </>
      )}

      {vista === "anios" && (
        <>
          {cabecera(`${anio - (anio % 12)} – ${anio - (anio % 12) + 11}`, () => setVista("dias"), () => setAnio(anio - 12), () => setAnio(anio + 12))}
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, i) => anio - (anio % 12) + i).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setAnio(a);
                  setVista("meses");
                }}
                className={cn(
                  "text-label focus-visible:ring-ring h-10 rounded-control tabular-nums outline-none hover:bg-muted focus-visible:ring-2",
                  a === anio ? "bg-marca-50 text-marca-700 font-semibold" : "text-tinta",
                )}
              >
                {a}
              </button>
            ))}
          </div>
        </>
      )}

      {!sinPie && (
        <div className="border-linea mt-3 flex justify-between border-t pt-2">
          <BotonPie onClick={() => alElegir("")}>{t("borrar")}</BotonPie>
          <BotonPie onClick={() => !fuera(hoy) && alElegir(hoy)} fuerte>
            {t("hoy")}
          </BotonPie>
        </div>
      )}
    </div>
  );
}

function BotonIcono({ etiqueta, onClick, children }: { etiqueta: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      className="text-tinta-2 hover:text-tinta focus-visible:ring-ring flex size-8 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-2"
    >
      {children}
    </button>
  );
}

// ── Mes ──────────────────────────────────────────────────────────────────────

function SelectorMes({ valor, alElegir }: { valor: string; alElegir: (mes: string) => void }) {
  const t = useTranslations("common.selectorFecha");
  const idioma = useLocale();
  const hoy = claveDia().slice(0, 7);
  const [anio, setAnio] = useState(Number((/^\d{4}-\d{2}$/.test(valor) ? valor : hoy).slice(0, 4)));
  const corto = new Intl.DateTimeFormat(idioma, { month: "short", timeZone: "UTC" });

  return (
    <div className="w-[17.5rem]">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-body text-tinta px-2 font-semibold tabular-nums">{anio}</span>
        <div className="flex">
          <BotonIcono etiqueta={t("anterior")} onClick={() => setAnio(anio - 1)}>
            <ChevronLeft className="size-4" />
          </BotonIcono>
          <BotonIcono etiqueta={t("siguiente")} onClick={() => setAnio(anio + 1)}>
            <ChevronRight className="size-4" />
          </BotonIcono>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => {
          const clave = `${anio}-${pad(i + 1)}`;

          return (
            <button
              key={clave}
              type="button"
              onClick={() => alElegir(clave)}
              className={cn(
                "text-label focus-visible:ring-ring h-10 rounded-control capitalize outline-none focus-visible:ring-2",
                clave === valor ? "bg-marca-500 font-semibold text-white" : cn("text-tinta hover:bg-muted", clave === hoy && "ring-marca-300 ring-1"),
              )}
            >
              {corto.format(new Date(Date.UTC(2024, i, 1)))}
            </button>
          );
        })}
      </div>
      <div className="border-linea mt-3 flex justify-between border-t pt-2">
        <BotonPie onClick={() => alElegir("")}>{t("borrar")}</BotonPie>
        <BotonPie onClick={() => alElegir(hoy)} fuerte>
          {t("esteMes")}
        </BotonPie>
      </div>
    </div>
  );
}

// ── Hora ─────────────────────────────────────────────────────────────────────

function SelectorHora({ valor, paso, alElegir }: { valor: string; paso: number; alElegir: (hora: string, cerrar: boolean) => void }) {
  const t = useTranslations("common.selectorFecha");
  const [h, m] = /^\d{2}:\d{2}/.test(valor) ? [valor.slice(0, 2), valor.slice(3, 5)] : ["", ""];
  // `step` viene en segundos (300 = cada 5 minutos); menos de un minuto no tiene sentido en el portal.
  const cada = Math.max(1, Math.round(paso / 60));
  const minutos = Array.from({ length: Math.ceil(60 / cada) }, (_, i) => pad(i * cada));
  const horas = Array.from({ length: 24 }, (_, i) => pad(i));

  const columna = (titulo: string, opciones: string[], actual: string, alPulsar: (v: string) => void) => (
    <div className="flex flex-col">
      <span className="text-meta mb-1 text-center font-semibold">{titulo}</span>
      <div className="border-linea h-56 w-16 overflow-y-auto rounded-control border p-1 [scrollbar-width:thin]">
        {opciones.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => alPulsar(o)}
            ref={(el) => {
              if (el && o === actual) el.scrollIntoView({ block: "center" });
            }}
            className={cn(
              "text-body focus-visible:ring-ring flex h-9 w-full items-center justify-center rounded-control tabular-nums outline-none focus-visible:ring-2",
              o === actual ? "bg-marca-500 font-semibold text-white" : "text-tinta hover:bg-muted",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex justify-center gap-2">
      {columna(t("horas"), horas, h, (v) => alElegir(`${v}:${m || "00"}`, false))}
      {columna(t("minutos"), minutos, m, (v) => alElegir(`${h || "08"}:${v}`, Boolean(h)))}
    </div>
  );
}
