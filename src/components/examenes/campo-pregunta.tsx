"use client";

import { useRef, useState, useTransition } from "react";
import { AlertCircle, FileUp, Upload } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PreguntaEstudiante, Respuesta } from "@/lib/examenes";
import { GRUPOS_FORMATO, type GrupoFormato } from "@/lib/tareas-entrega";
import { cn } from "@/lib/utils";
import { subirArchivoExamen, type ErrorExamen } from "@/server/examenes/acciones";

const OPCION = "text-body flex min-h-12 w-full items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors";
const marcada = (si: boolean) => (si ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte hover:bg-muted");

/** Extensiones de los grupos que pide una pregunta de archivo, para el `accept` del selector. */
function aceptar(formatos: readonly string[]): string {
  return formatos.map((f) => `.${f}`).join(",");
}

/**
 * Cómo se contesta cada tipo. Opciones grandes, de un toque, porque casi todos lo toman en el teléfono.
 * `onCambio` actualiza la respuesta en la pantalla; el guardado lo decide `TomarExamen`.
 */
export function CampoPregunta({
  pregunta,
  respuesta,
  onCambio,
  intentoId,
  archivoNombre,
  formatosPorDefecto,
  onArchivo,
}: {
  pregunta: PreguntaEstudiante;
  respuesta: Respuesta | null;
  onCambio: (r: Respuesta | null) => void;
  intentoId: string;
  archivoNombre: string | null;
  formatosPorDefecto: string[];
  onArchivo: (nombre: string) => void;
}) {
  const t = useTranslations("examenes");
  const [subiendo, iniciar] = useTransition();
  const [error, setError] = useState<ErrorExamen | null>(null);
  const selector = useRef<HTMLInputElement>(null);

  switch (pregunta.tipo) {
    case "verdadero_falso":
      return (
        <div role="radiogroup" className="grid grid-cols-2 gap-3">
          {[true, false].map((v) => (
            <button key={String(v)} type="button" role="radio" aria-checked={respuesta?.valor === v}
              onClick={() => onCambio({ valor: v })} className={cn(OPCION, "justify-center font-medium", marcada(respuesta?.valor === v))}>
              {v ? t("types.true") : t("types.false")}
            </button>
          ))}
        </div>
      );
    case "seleccion_unica":
    case "seleccion_multiple": {
      const multiple = pregunta.tipo === "seleccion_multiple";
      const elegidas = respuesta?.elegidas ?? [];
      return (
        <div role={multiple ? "group" : "radiogroup"} className="space-y-2">
          {multiple && <p className="text-meta">{t("take.chooseMany")}</p>}
          {(pregunta.datos.opciones ?? []).map((o) => {
            const si = elegidas.includes(o.id);
            return (
              <button key={o.id} type="button" role={multiple ? "checkbox" : "radio"} aria-checked={si}
                onClick={() => {
                  const nuevas = multiple ? (si ? elegidas.filter((e) => e !== o.id) : [...elegidas, o.id]) : [o.id];
                  onCambio(nuevas.length ? { elegidas: nuevas } : null);
                }}
                className={cn(OPCION, marcada(si))}>
                <span aria-hidden className={cn("flex size-5 shrink-0 items-center justify-center border-2", multiple ? "rounded-[5px]" : "rounded-full", si ? "border-marca-500 bg-marca-500" : "border-linea-fuerte")}>
                  {si && <span className={cn("bg-background", multiple ? "size-2 rounded-[2px]" : "size-2 rounded-full")} />}
                </span>
                {o.texto}
              </button>
            );
          })}
        </div>
      );
    }
    case "completar":
      return (
        <Input className="h-12 text-base" value={respuesta?.texto ?? ""} maxLength={500} autoComplete="off"
          onChange={(e) => onCambio({ texto: e.target.value })} placeholder={t("take.yourAnswer")} aria-label={t("take.yourAnswer")} />
      );
    case "llenar_frase": {
      const partes = pregunta.datos.partes ?? [];
      const huecos = respuesta?.huecos ?? [];
      return (
        <p className="text-body leading-[3rem]">
          {partes.map((parte, i) => (
            <span key={i}>
              {parte}
              {i < partes.length - 1 && (
                <input
                  value={huecos[i] ?? ""}
                  maxLength={200}
                  autoComplete="off"
                  aria-label={t("take.blankN", { n: i + 1 })}
                  onChange={(e) => {
                    const nuevos = Array.from({ length: partes.length - 1 }, (_, k) => (k === i ? e.target.value : (huecos[k] ?? "")));
                    onCambio({ huecos: nuevos });
                  }}
                  className="mx-1 inline-block h-9 w-36 rounded-control border border-linea-fuerte bg-background px-2 text-base outline-none focus-visible:border-marca-500 focus-visible:ring-2 focus-visible:ring-ring"
                />
              )}
            </span>
          ))}
        </p>
      );
    }
    case "respuesta_escrita":
      return (
        <Textarea rows={8} className="text-base" value={respuesta?.texto ?? ""} maxLength={10000}
          onChange={(e) => onCambio({ texto: e.target.value })} placeholder={t("take.writeHint")} aria-label={t("take.yourAnswer")} />
      );
    case "ejercicio":
      return (
        <Textarea rows={5} className="text-base" value={respuesta?.texto ?? ""} maxLength={5000}
          onChange={(e) => onCambio({ texto: e.target.value })} placeholder={t("take.exerciseHint")} aria-label={t("take.yourAnswer")} />
      );
    case "archivo": {
      const formatos = pregunta.datos.formatos?.length ? pregunta.datos.formatos : formatosPorDefecto;
      const grupos = (Object.keys(GRUPOS_FORMATO) as GrupoFormato[]).filter((g) => GRUPOS_FORMATO[g].some((f) => formatos.includes(f)));
      return (
        <div className="space-y-3">
          <input
            ref={selector}
            type="file"
            className="sr-only"
            accept={aceptar(formatos)}
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              if (!archivo) return;
              setError(null);
              const datos = new FormData();
              datos.set("intento", intentoId);
              datos.set("pregunta", pregunta.id);
              datos.set("archivo", archivo);
              iniciar(async () => {
                const r = await subirArchivoExamen(datos);
                if (r.ok) onArchivo(archivo.name);
                else setError(r.error);
              });
              e.target.value = "";
            }}
          />
          {archivoNombre && (
            <p className="text-body flex items-center gap-2">
              <FileUp aria-hidden className="size-4 text-marca-600" />
              {archivoNombre}
            </p>
          )}
          <Button type="button" variant="outline" size="lg" cargando={subiendo} onClick={() => selector.current?.click()}>
            <Upload aria-hidden />
            {archivoNombre ? t("take.replaceFile") : t("take.uploadFile")}
          </Button>
          <p className="text-meta">{t("take.fileFormats", { formatos: grupos.map((g) => t(`formats.${g}`)).join(", ") })}</p>
          {error && (
            <p role="alert" className="text-label flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-background">
              <AlertCircle aria-hidden className="size-4 shrink-0" />
              {t(`errors.${error}`)}
            </p>
          )}
        </div>
      );
    }
  }
}
