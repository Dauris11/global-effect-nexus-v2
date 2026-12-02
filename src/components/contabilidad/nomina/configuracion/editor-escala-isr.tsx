"use client";

import { useMemo, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { useRouter } from "@/i18n/navigation";
import { validarTramos, type TramoIsrEditable } from "@/lib/contabilidad/nomina-configuracion";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import {
  crearEscalaIsrAction,
  guardarEscalaIsrAction,
} from "@/server/contabilidad/nomina/configuracion/acciones";
import type { EscalaIsr } from "@/server/contabilidad/nomina/configuracion/consultas";

import { CLASE_INPUT_CIFRA, SeccionConfig } from "./seccion-config";

const TRAMO_VACIO: TramoIsrEditable = { desde: "", hasta: "", tasa: "", cuota: "0", excedente: "" };

/**
 * Escala anual del ISR, un año a la vez. Se elige el año con los chips: así la
 * escala de 2027 (que ya puede estar cargada) no se confunde con la que rige hoy.
 */
export function EditorEscalaIsr({
  escalas,
  puedeEditar,
}: {
  escalas: readonly EscalaIsr[];
  puedeEditar: boolean;
}) {
  const t = useTranslations("contab.nomina.config");
  const router = useRouter();
  const avisar = useToast();

  const inicial = escalas.find((e) => e.vigenteHoy) ?? escalas[escalas.length - 1];
  const [seleccionId, setSeleccionId] = useState<string | null>(inicial?.id ?? null);
  const seleccion = escalas.find((e) => e.id === seleccionId) ?? inicial ?? null;

  // Borradores por escala: cambiar de año no pierde lo que se estaba editando.
  const [borradores, setBorradores] = useState<Record<string, TramoIsrEditable[]>>({});
  const tramos = seleccion ? (borradores[seleccion.id] ?? seleccion.tramos) : [];
  const [guardando, setGuardando] = useState(false);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const siguienteAnio = useMemo(
    () => (escalas.length ? Math.max(...escalas.map((e) => e.anio)) + 1 : new Date().getFullYear()),
    [escalas],
  );

  function cambiar(indice: number, campo: keyof TramoIsrEditable, valor: string) {
    if (!seleccion) return;
    setError(null);
    setBorradores((prev) => ({
      ...prev,
      [seleccion.id]: tramos.map((tramo, i) => (i === indice ? { ...tramo, [campo]: valor } : tramo)),
    }));
  }

  function agregarTramo() {
    if (!seleccion) return;
    // El nuevo tramo queda abierto («en adelante»): el que era último necesita su «Hasta».
    setBorradores((prev) => ({ ...prev, [seleccion.id]: [...tramos, { ...TRAMO_VACIO }] }));
  }

  function quitarTramo(indice: number) {
    if (!seleccion) return;
    const siguientes = tramos.filter((_, i) => i !== indice);
    if (siguientes.length) siguientes[siguientes.length - 1] = { ...siguientes[siguientes.length - 1], hasta: "" };
    setBorradores((prev) => ({ ...prev, [seleccion.id]: siguientes }));
  }

  async function guardar() {
    if (!seleccion) return;
    const invalido = validarTramos(tramos);
    if (invalido) {
      setError(t(`errores.${invalido}`));
      return;
    }
    setGuardando(true);
    try {
      const res = await guardarEscalaIsrAction({ id: seleccion.id, tramos });
      if (!res.ok) {
        setError(t(`errores.${res.error}`));
        return;
      }
      setBorradores((prev) => {
        const { [seleccion.id]: _descartado, ...resto } = prev;
        return resto;
      });
      avisar({ titulo: t("guardadoOk") });
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  async function crearAnio() {
    setCreando(true);
    setError(null);
    try {
      const res = await crearEscalaIsrAction({ anio: siguienteAnio });
      if (!res.ok) {
        setError(t(`errores.${res.error}`));
        return;
      }
      avisar({ titulo: t("isr.escalaCreadaOk", { anio: String(siguienteAnio) }) });
      router.refresh();
    } finally {
      setCreando(false);
    }
  }

  const ayuda = seleccion?.fuente ? [t("isr.ayuda"), t("isr.fuente", { fuente: seleccion.fuente })] : t("isr.ayuda");

  return (
    <SeccionConfig
      titulo={t("isr.titulo")}
      ayuda={ayuda}
      etiquetaAyuda={t("masInformacion")}
      acciones={
        puedeEditar && (
          <span className="inline-flex items-center gap-1">
            <Button type="button" variant="outline" size="sm" cargando={creando} disabled={creando} onClick={crearAnio}>
              <Plus className="size-4" />
              {t("isr.crearAnio", { anio: String(siguienteAnio) })}
            </Button>
            <TooltipAyuda texto={t("isr.crearAnioAyuda")} etiqueta={t("masInformacion")} />
          </span>
        )
      }
    >
      {!seleccion ? (
        <p className="text-meta">{t("isr.sinEscalas")}</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label={t("isr.selectorAnio")} className="flex flex-wrap gap-1.5">
              {escalas.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  role="tab"
                  aria-selected={e.id === seleccion.id}
                  onClick={() => {
                    setSeleccionId(e.id);
                    setError(null);
                  }}
                  className={cn(
                    "min-h-9 rounded-full border px-3.5 text-sm font-medium tabular-nums transition-colors",
                    e.id === seleccion.id
                      ? "border-marca-500 bg-marca-50 text-marca-700"
                      : "border-linea text-tinta-2 hover:border-linea-fuerte hover:text-tinta",
                  )}
                >
                  {e.anio}
                </button>
              ))}
            </div>
            {seleccion.vigenteHoy ? (
              <StatusBadge status="activo" label={t("isr.vigente")} />
            ) : (
              <StatusBadge status="pendiente" label={t("isr.desdeFecha", { fecha: fechaDdMmYyyy(seleccion.desde) })} />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-xs uppercase tracking-wider text-tinta-2">
                <tr className="border-b border-linea">
                  <th className="w-16 px-2 py-2 text-left font-medium">{t("isr.colTramo")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("isr.colDesde")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("isr.colHasta")}</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">{t("isr.colTasa")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("isr.colCuota")}</th>
                  <th className="px-2 py-2 text-right font-medium">{t("isr.colExcedente")}</th>
                  {puedeEditar && <th className="w-12 px-2 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {tramos.map((tramo, i) => {
                  const ultimo = i === tramos.length - 1;
                  const n = String(i + 1);
                  return (
                    <tr key={i}>
                      <td className="px-2 py-2 font-mono text-tinta-2 tabular-nums">{n}</td>
                      <td className="px-2 py-2">
                        <Input
                          inputMode="decimal"
                          aria-label={`${t("isr.colDesde")} · ${n}`}
                          value={tramo.desde}
                          disabled={!puedeEditar}
                          onChange={(e) => cambiar(i, "desde", e.target.value)}
                          className={CLASE_INPUT_CIFRA}
                        />
                      </td>
                      <td className="px-2 py-2">
                        {ultimo ? (
                          <span className="block pr-3 text-right text-tinta-3">{t("isr.enAdelante")}</span>
                        ) : (
                          <Input
                            inputMode="decimal"
                            aria-label={`${t("isr.colHasta")} · ${n}`}
                            value={tramo.hasta}
                            disabled={!puedeEditar}
                            onChange={(e) => cambiar(i, "hasta", e.target.value)}
                            className={CLASE_INPUT_CIFRA}
                          />
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          inputMode="decimal"
                          aria-label={`${t("isr.colTasa")} · ${n}`}
                          value={tramo.tasa}
                          disabled={!puedeEditar}
                          onChange={(e) => cambiar(i, "tasa", e.target.value)}
                          className={CLASE_INPUT_CIFRA}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          inputMode="decimal"
                          aria-label={`${t("isr.colCuota")} · ${n}`}
                          value={tramo.cuota}
                          disabled={!puedeEditar}
                          onChange={(e) => cambiar(i, "cuota", e.target.value)}
                          className={CLASE_INPUT_CIFRA}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          inputMode="decimal"
                          aria-label={`${t("isr.colExcedente")} · ${n}`}
                          value={tramo.excedente}
                          disabled={!puedeEditar}
                          onChange={(e) => cambiar(i, "excedente", e.target.value)}
                          className={CLASE_INPUT_CIFRA}
                        />
                      </td>
                      {puedeEditar && (
                        <td className="px-2 py-2 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("isr.quitarTramo", { n })}
                            title={t("isr.quitarTramo", { n })}
                            disabled={tramos.length <= 1}
                            onClick={() => quitarTramo(i)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {error && <AvisoError>{error}</AvisoError>}

          {puedeEditar && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linea pt-4">
              <Button type="button" variant="ghost" size="sm" onClick={agregarTramo}>
                <Plus className="size-4" />
                {t("isr.agregarTramo")}
              </Button>
              <Button type="button" variant="primary" size="md" cargando={guardando} disabled={guardando} onClick={guardar}>
                <Save className="size-4" />
                {t("isr.guardarEscala")}
              </Button>
            </div>
          )}
        </div>
      )}
    </SeccionConfig>
  );
}
