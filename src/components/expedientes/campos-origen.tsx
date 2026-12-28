"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Label } from "@/components/ui/label";
import { origenDe } from "@/lib/origen-expediente";
import type { ExpedienteCompleto } from "@/server/expedientes/consultas";

type Opcion = { value: string; label: string };
export type OpcionesDeOrigen = { liceos: Opcion[]; profesores: Opcion[] };

/** Un desplegable y, si lo escrito a mano no coincide, ese texto debajo con la casilla para darlo por resuelto. */
function Elegir({ nombre, texto, confirmar, etiqueta, opciones, actual, escrito, valorTexto, soloLectura }: {
  nombre: string;
  /** Campo de texto antiguo: viaja oculto para que guardar no lo borre. */
  texto: string;
  confirmar: string;
  etiqueta: string;
  opciones: readonly Opcion[];
  actual: string | null;
  escrito: string | null;
  valorTexto: string | null;
  soloLectura: boolean;
}) {
  const t = useTranslations("records.origen");
  const [elegido, setElegido] = useState(actual ?? "");

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`exp-${nombre}`}>{etiqueta}</Label>
      <select id={`exp-${nombre}`} name={nombre} value={elegido} onChange={(e) => setElegido(e.target.value)} disabled={soloLectura} className="campo w-full">
        {/* Con uno ya elegido se cambia por otro, no se deja sin ninguno. */}
        {!actual && <option value="">{t("sinElegir")}</option>}
        {opciones.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <input type="hidden" name={texto} value={valorTexto ?? ""} />
      {escrito && (
        <div className="text-meta space-y-1">
          <p>{t("escrito", { texto: escrito })}</p>
          {!soloLectura && actual && elegido === actual && (
            <label className="flex min-h-11 items-center gap-2 text-tinta">
              <input type="checkbox" name={confirmar} value="1" className="size-4 accent-marca-500" />
              {t("confirmar")}
            </label>
          )}
        </div>
      )}
    </div>
  );
}

/** Liceo y profesor de Habitudes, elegidos de la lista: el mismo dato que usan los filtros, el tablero y Profesores. */
export function CamposOrigen({ valores, opciones, soloLectura, etiquetas }: {
  valores: Partial<ExpedienteCompleto>;
  opciones: OpcionesDeOrigen;
  soloLectura: boolean;
  etiquetas: { liceo: string; profesor: string };
}) {
  const [liceoId, profesorId] = [valores.liceo_id ?? null, valores.reclutado_por ?? null];
  const o = origenDe({
    liceo_nombre: valores.liceo_nombre ?? null,
    centro_educativo: valores.centro_educativo ?? null,
    reclutado_por_nombre: valores.reclutado_por_nombre ?? null,
    facilitador_habitudes: valores.facilitador_habitudes ?? null,
  });

  return (
    <>
      <Elegir nombre="liceo_id" texto="centro_educativo" confirmar="confirmar_liceo" etiqueta={etiquetas.liceo} opciones={opciones.liceos} actual={liceoId} escrito={o.liceoEscrito} valorTexto={valores.centro_educativo ?? null} soloLectura={soloLectura} />
      <Elegir nombre="reclutado_por" texto="facilitador_habitudes" confirmar="confirmar_profesor" etiqueta={etiquetas.profesor} opciones={opciones.profesores} actual={profesorId} escrito={o.profesorEscrito} valorTexto={valores.facilitador_habitudes ?? null} soloLectura={soloLectura} />
    </>
  );
}
