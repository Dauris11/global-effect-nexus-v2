"use client";

import { useState, useTransition } from "react";
import { AlertCircle, FileUp, Loader2 } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { CampoArchivo } from "@/components/app/campo-archivo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PreguntaEstudiante, Respuesta } from "@/lib/examenes";
import { codificarReferencia } from "@/lib/subidas";
import { MAXIMO_MB_ENTREGA } from "@/lib/tareas-entrega";
import { cn } from "@/lib/utils";
import { subirArchivoExamen, type ErrorExamen } from "@/server/examenes/acciones";

const OPCION = "text-body flex min-h-12 w-full items-center gap-3 rounded-card border px-4 py-3 text-left transition-colors";
const marcada = (si: boolean) => (si ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte hover:bg-muted");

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
  soloVista = false,
}: {
  pregunta: PreguntaEstudiante;
  respuesta: Respuesta | null;
  onCambio: (r: Respuesta | null) => void;
  intentoId: string;
  archivoNombre: string | null;
  formatosPorDefecto: string[];
  onArchivo: (nombre: string) => void;
  /** Vista previa del docente: el archivo no se sube a ningún sitio. */
  soloVista?: boolean;
}) {
  const t = useTranslations("examenes");
  const [guardando, iniciar] = useTransition();
  const [error, setError] = useState<ErrorExamen | null>(null);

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
        <Input className="text-base" value={respuesta?.texto ?? ""} maxLength={500} autoComplete="off"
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
                  className="campo mx-1 inline-block w-36"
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
      if (soloVista) {
        return (
          <p className="text-label flex items-center gap-2 rounded-card border border-dashed border-linea-fuerte px-4 py-6 text-tinta-2">
            <FileUp aria-hidden className="size-4 shrink-0" />
            {t("take.uploadHere", { formatos: formatos.join(", ").toUpperCase() })}
          </p>
        );
      }
      return (
        <div className="space-y-3">
          {/* El archivo sube directo a Storage con su barra; al terminar, la respuesta se guarda con su referencia.
              El tope fino de cada examen (`limite_mb`) no llega aquí: lo revisa la acción, como siempre. */}
          <CampoArchivo
            name="archivo"
            tipo="documento"
            extensiones={formatos}
            maxMb={MAXIMO_MB_ENTREGA}
            onCambio={(refs) => {
              const ref = refs[0];
              if (!ref) return;
              setError(null);
              const datos = new FormData();
              datos.set("intento", intentoId);
              datos.set("pregunta", pregunta.id);
              datos.set("archivo", codificarReferencia(ref));
              iniciar(async () => {
                const r = await subirArchivoExamen(datos);
                if (r.ok) onArchivo(ref.nombre);
                else setError(r.error);
              });
            }}
          />
          {archivoNombre && (
            <p className="text-body flex items-center gap-2">
              {guardando ? (
                <Loader2 aria-hidden className="size-4 animate-spin text-marca-600" />
              ) : (
                <FileUp aria-hidden className="size-4 text-marca-600" />
              )}
              {archivoNombre}
            </p>
          )}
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
