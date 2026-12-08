"use client";

import {
  CheckSquare,
  CircleDot,
  AlignLeft,
  FileUp,
  PenLine,
  Sigma,
  TextCursorInput,
  ToggleLeft,
  type LucideIcon,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import type { ClavePregunta, DatosPregunta, EstadoDeRespuesta, Respuesta, TipoPregunta } from "@/lib/examenes";
import { cn } from "@/lib/utils";

/** Un icono por tipo, para que el tipo se reconozca sin leer la etiqueta. */
export const ICONO_TIPO: Record<TipoPregunta, LucideIcon> = {
  verdadero_falso: ToggleLeft,
  seleccion_unica: CircleDot,
  seleccion_multiple: CheckSquare,
  respuesta_escrita: AlignLeft,
  completar: PenLine,
  llenar_frase: TextCursorInput,
  ejercicio: Sigma,
  archivo: FileUp,
};

/** Resultado de una pregunta: «Correcta», «Parcial», «Incorrecta» o «Por revisar», siempre con icono. */
export function EstadoRespuesta({ estado }: { estado: EstadoDeRespuesta }) {
  const t = useTranslations("examenes.revision");

  if (estado === "pendiente") return <StatusBadge status="en_revision" label={t("pending")} />;
  if (estado === "correcta") return <StatusBadge status="aprobado" label={t("right")} />;
  if (estado === "parcial") return <StatusBadge status="tarde" label={t("partial")} />;
  return <StatusBadge status="rechazado" label={t("wrong")} />;
}

/**
 * Lo que contestó el estudiante y, si se pasa `clave`, la respuesta correcta al lado. Lo usan la revisión del
 * estudiante (solo con «mostrar respuestas») y la del docente.
 */
export function RespuestaVista({
  tipo,
  datos,
  respuesta,
  archivo,
  clave,
}: {
  tipo: TipoPregunta;
  datos: DatosPregunta;
  respuesta: Respuesta | null;
  archivo?: { nombre: string | null; enlace?: string | null };
  clave?: ClavePregunta | null;
}) {
  const t = useTranslations("examenes");
  const vacio = <p className="text-label text-tinta-3">{t("revision.blank")}</p>;

  switch (tipo) {
    case "verdadero_falso":
      return (
        <div className="text-body space-y-1">
          {typeof respuesta?.valor === "boolean" ? <p>{respuesta.valor ? t("types.true") : t("types.false")}</p> : vacio}
          {clave && typeof clave.valor === "boolean" && (
            <p className="text-label text-tinta-2">{t("revision.correctIs", { r: clave.valor ? t("types.true") : t("types.false") })}</p>
          )}
        </div>
      );
    case "seleccion_unica":
    case "seleccion_multiple": {
      const elegidas = new Set(respuesta?.elegidas ?? []);
      const correctas = new Set(clave?.correctas ?? []);
      return (
        <ul className="space-y-1.5">
          {(datos.opciones ?? []).map((o) => (
            <li
              key={o.id}
              className={cn(
                "text-body flex items-center gap-2 rounded-control border px-3 py-2",
                elegidas.has(o.id) ? "border-marca-500 bg-marca-50" : "border-linea",
              )}
            >
              <span className="flex-1">{o.texto}</span>
              {elegidas.has(o.id) && <span className="text-meta text-marca-700">{t("revision.yourChoice")}</span>}
              {clave && correctas.has(o.id) && <StatusBadge status="aprobado" label={t("revision.correctOption")} />}
            </li>
          ))}
        </ul>
      );
    }
    case "completar":
      return (
        <div className="text-body space-y-1">
          {respuesta?.texto ? <p>{respuesta.texto}</p> : vacio}
          {clave?.aceptadas?.length ? <p className="text-label text-tinta-2">{t("revision.correctIs", { r: clave.aceptadas.join(" · ") })}</p> : null}
        </div>
      );
    case "llenar_frase": {
      const partes = datos.partes ?? [];
      return (
        <div className="space-y-2">
          <p className="text-body leading-8">
            {partes.map((parte, i) => (
              <span key={i}>
                {parte}
                {i < partes.length - 1 && (
                  <span className="mx-1 rounded-control border border-linea-fuerte px-2 py-0.5 font-medium">
                    {respuesta?.huecos?.[i]?.trim() || "—"}
                  </span>
                )}
              </span>
            ))}
          </p>
          {clave?.huecos?.length ? (
            <p className="text-label text-tinta-2">
              {t("revision.correctIs", { r: clave.huecos.map((h, i) => `${i + 1}) ${h.join(" / ")}`).join("  ") })}
            </p>
          ) : null}
        </div>
      );
    }
    case "respuesta_escrita":
      return (
        <div className="text-body space-y-1">
          {respuesta?.texto ? <p className="whitespace-pre-wrap">{respuesta.texto}</p> : vacio}
          {clave?.modelo ? <p className="text-label whitespace-pre-wrap text-tinta-2">{t("revision.modelIs", { r: clave.modelo })}</p> : null}
        </div>
      );
    case "ejercicio":
      return (
        <div className="text-body space-y-1">
          {respuesta?.texto ? <p className="whitespace-pre-wrap">{respuesta.texto}</p> : vacio}
          {clave && typeof clave.numero === "number" && (
            <p className="text-label text-tinta-2">
              {t("revision.correctIs", { r: clave.tolerancia ? `${clave.numero} ± ${clave.tolerancia}` : String(clave.numero) })}
            </p>
          )}
        </div>
      );
    case "archivo":
      if (!archivo?.nombre) return vacio;
      return archivo.enlace ? (
        <a href={archivo.enlace} target="_blank" rel="noreferrer" className="text-body inline-flex min-h-11 items-center gap-2 text-marca-600 hover:underline">
          <FileUp aria-hidden className="size-4" />
          {archivo.nombre}
        </a>
      ) : (
        <p className="text-body">{archivo.nombre}</p>
      );
  }
}
