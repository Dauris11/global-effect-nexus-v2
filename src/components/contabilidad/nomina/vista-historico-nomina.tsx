"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, ChevronRight, Download, History, Loader2 } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";
import {
  generarTxtTssAccion,
  obtenerNominaDetalladaAction,
} from "@/server/contabilidad/nomina/acciones";
import type { NominaDetallada, NominaResumen } from "@/server/contabilidad/nomina/consultas";

import { TablaLineasNomina } from "./tabla-lineas-nomina";

function formatoRD(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Listado histórico de nóminas ya pagadas y contabilizadas.
 * Al hacer clic en una nómina se abre la misma tabla detallada de 11 columnas
 * generada originalmente y se permite volver a descargar el TXT TSS SUIR Plus.
 */
export function VistaHistoricoNomina({ nominas }: { nominas: NominaResumen[] }) {
  const t = useTranslations("contab.nomina");
  const tMeses = useTranslations("contab.presupuesto.meses");

  const [abierto, setAbierto] = useState(false);
  const [seleccionada, setSeleccionada] = useState<NominaResumen | null>(null);
  const [detalle, setDetalle] = useState<NominaDetallada | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, iniciarCarga] = useTransition();
  const [descargando, setDescargando] = useState(false);

  const nombreNomina = (n: Pick<NominaResumen, "periodo_tipo" | "mes" | "anio">) => {
    const tipo =
      n.periodo_tipo === "regalia_pascual"
        ? t("generacion.tipoPascual")
        : t("generacion.tipoNormal");
    return t("historico.nombreItem", {
      tipo,
      mes: tMeses(String(n.mes)),
      anio: n.anio,
    });
  };

  const abrirNomina = (n: NominaResumen) => {
    setSeleccionada(n);
    setDetalle(null);
    setError(null);
    setAbierto(true);
    iniciarCarga(async () => {
      try {
        const data = await obtenerNominaDetalladaAction(n.id);
        setDetalle(data);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : t("historico.errorCargar"));
      }
    });
  };

  const descargarSuir = async () => {
    if (!seleccionada) return;
    setDescargando(true);
    setError(null);
    try {
      const { nombreArchivo, contenido } = await generarTxtTssAccion(seleccionada.id);
      const blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreArchivo;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("historico.errorSuir"));
    } finally {
      setDescargando(false);
    }
  };

  if (nominas.length === 0) {
    return (
      <EmptyState
        icon={History}
        title={t("historico.vacioTitulo")}
        description={t("historico.vacioDescripcion")}
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/contabilidad/nomina">{t("titulo")}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <div className="divide-y divide-linea overflow-hidden rounded-xl border border-linea bg-card shadow-xs">
        {nominas.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => abrirNomina(n)}
            className="flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-2/60 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-tinta">{nombreNomina(n)}</span>
                <Badge variant="outline" className="border-linea bg-surface-2 font-mono text-xs text-tinta-2">
                  {n.codigo}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tinta-3">
                <span>
                  {t("historico.fechaPago")}:{" "}
                  <span className="font-mono tabular-nums text-tinta-2">{n.fecha_pago}</span>
                </span>
                <span>
                  {t("historico.empleados")}:{" "}
                  <span className="font-mono tabular-nums text-tinta-2">{n.empleados_conteo}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-tinta-3">
                  {t("neto")}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-tinta">
                  {formatoRD(n.total_neto)}
                </div>
              </div>
              <ChevronRight className="size-4 text-tinta-3 shrink-0" />
            </div>
          </button>
        ))}
      </div>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="w-[95vw] md:w-[95vw] md:max-w-[1380px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>
                {seleccionada ? nombreNomina(seleccionada) : t("historico.titulo")}
              </DialogTitle>
              {seleccionada && (
                <Badge variant="outline" className="border-linea bg-surface-2 font-mono text-xs text-tinta-2">
                  {seleccionada.codigo}
                </Badge>
              )}
            </div>
          </DialogHeader>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg"
            >
              {error}
            </div>
          )}

          {cargando ? (
            <div className="flex h-44 items-center justify-center gap-2 text-sm text-tinta-2">
              <Loader2 className="size-5 animate-spin text-marca-500" />
              {t("generacion.cargandoDetalle")}
            </div>
          ) : detalle ? (
            <TablaLineasNomina lineas={detalle.lineas} />
          ) : null}

          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={descargarSuir}
                disabled={descargando || cargando || !detalle}
              >
                {descargando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                {t("descargarTss")}
              </Button>

              {detalle?.asiento_id && (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/contabilidad/asientos/${detalle.asiento_id}`}>
                    <BookOpen className="size-4" />
                    {t("generacion.verAsientoContable")}
                  </Link>
                </Button>
              )}
            </div>

            <Button type="button" variant="ghost" size="sm" onClick={() => setAbierto(false)}>
              {t("cerrar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
