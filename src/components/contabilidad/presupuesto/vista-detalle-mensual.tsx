"use client";

import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, Lock, Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { Link, useRouter } from "@/i18n/navigation";
import { redondear } from "@/lib/contabilidad/cajas";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { cn } from "@/lib/utils";
import { guardarPresupuestoMensualAction } from "@/server/contabilidad/presupuesto/acciones";
import type { DetalleMensualArea } from "@/server/contabilidad/presupuesto/consultas";

/**
 * Color del resultado (presupuestado − ejecutado). En gasto, negativo es haber
 * gastado de más. En ingreso, negativo es haber cobrado de más (favorable) y lo
 * positivo queda neutro: lo aún no cobrado no es una alerta, o lo serían casi
 * todos los meses del año.
 */
function claseResultado(resultado: number, esGasto: boolean, neutro: string): string {
  if (Math.abs(resultado) <= 0.005) return neutro;
  if (esGasto) return resultado > 0 ? "text-status-success-fg" : "text-status-danger-fg";
  return resultado < 0 ? "text-status-success-fg" : neutro;
}

/**
 * Nivel 4 del módulo de Presupuesto: detalle de 12 meses de un área (gasto o
 * ingreso). Presupuestado se captura una vez y queda bloqueado; Ejecutado sale de
 * los asientos y cada mes se despliega para ver qué cuentas lo originaron.
 */
export function VistaDetalleMensual({
  detalle,
  puedeRegistrar,
}: {
  detalle: DetalleMensualArea;
  puedeRegistrar: boolean;
}) {
  const t = useTranslations("contab.presupuesto");
  const router = useRouter();
  const avisar = useToast();

  const { general, presupuestoId, categoria, tipo, bloqueado, guardadoEn, guardadoPor } = detalle;
  const esGasto = categoria === "gasto";
  const editable = !bloqueado && puedeRegistrar;

  const [valores, setValores] = useState<Record<number, string>>(() => {
    const mapa: Record<number, string> = {};
    for (const m of detalle.meses) {
      mapa[m.mes] = m.presupuestado > 0 ? m.presupuestado.toFixed(2) : "";
    }
    return mapa;
  });
  const [abiertos, setAbiertos] = useState<ReadonlySet<number>>(() => new Set());

  const [confirmarAbierto, setConfirmarAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filasCalculadas = useMemo(
    () =>
      detalle.meses.map((m) => {
        const presupuestado = editable
          ? Math.max(0, redondear(Number(valores[m.mes]) || 0))
          : m.presupuestado;
        return {
          ...m,
          presupuestado,
          resultado: redondear(presupuestado - m.ejecutado),
        };
      }),
    [detalle.meses, editable, valores],
  );

  const totales = useMemo(() => {
    const totalPres = redondear(filasCalculadas.reduce((acc, f) => acc + f.presupuestado, 0));
    const totalEjec = redondear(filasCalculadas.reduce((acc, f) => acc + f.ejecutado, 0));
    return { totalPres, totalEjec, totalRes: redondear(totalPres - totalEjec) };
  }, [filasCalculadas]);

  function alternarMes(mes: number) {
    setAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(mes)) siguiente.delete(mes);
      else siguiente.add(mes);
      return siguiente;
    });
  }

  async function confirmarGuardadoMensual() {
    setError(null);
    setGuardando(true);
    try {
      const res = await guardarPresupuestoMensualAction({
        presupuestoId,
        tipoId: tipo.id,
        meses: filasCalculadas.map((f) => ({ mes: f.mes, presupuestado: f.presupuestado })),
      });
      if (!res.ok) {
        setError(t(`errores.${res.error}` as never));
        setConfirmarAbierto(false);
        return;
      }
      setConfirmarAbierto(false);
      avisar({ titulo: t("mensualGuardadoOk") });
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  const ayudaPresupuestado = bloqueado
    ? guardadoPor && guardadoEn
      ? t("avisoBloqueadoConFecha", { usuario: guardadoPor, fecha: guardadoEn })
      : t("avisoBloqueado")
    : t("columnaPresupuestadoAbierta");

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 max-w-full text-tinta-2">
          <Link href={`/contabilidad/presupuesto/${general.id}/${categoria}`}>
            <ChevronLeft className="size-4" />
            <span className="truncate">
              {t("volverArea", {
                categoria: esGasto ? t("presupuestoGasto") : t("presupuestoIngreso"),
                titulo: general.titulo,
                anio: String(general.anio),
              })}
            </span>
          </Link>
        </Button>

        <PageHeader
          title={tipo.nombre}
          subtitle={t("detalleMensualSubtitulo", {
            titulo: general.titulo,
            anio: String(general.anio),
          })}
          secondaryActions={
            <span className="inline-flex items-center gap-1">
              {bloqueado ? (
                <StatusBadge status="cerrado" label={t("bloqueadoEtiqueta")} />
              ) : (
                <StatusBadge status="pendiente" label={t("capturaAbierta")} />
              )}
              <TooltipAyuda texto={ayudaPresupuestado} etiqueta={t("masInformacion")} />
            </span>
          }
          primaryAction={
            editable ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={guardando}
                onClick={() => {
                  setError(null);
                  setConfirmarAbierto(true);
                }}
              >
                <Save className="size-4" />
                {t("guardarMensual")}
              </Button>
            ) : undefined
          }
        />
      </div>

      <div className="space-y-2.5 rounded-card border border-linea bg-card p-4 shadow-card">
        <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
          {t("cuentasQueAlimentan")}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {tipo.cuentas.map((c) => (
            <Badge key={c.id} variant="neutra" className="font-normal text-tinta">
              <span className="font-mono text-xs text-tinta-2">{c.codigo}</span>
              <span className="ml-1">{c.nombre}</span>
            </Badge>
          ))}
        </div>
      </div>

      {error && <AvisoError>{error}</AvisoError>}

      <div className="overflow-x-auto rounded-card border border-linea bg-card shadow-card">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-linea text-xs uppercase tracking-wider text-tinta-2">
            <tr>
              <th className="w-48 px-4 py-3 font-medium">{t("colMes")}</th>
              <th className="w-52 px-4 py-3 text-right font-medium">
                <span className="inline-flex items-center justify-end gap-1">
                  {bloqueado && <Lock className="size-3 text-tinta-3" aria-hidden />}
                  {t("colPresupuestado")}
                  <TooltipAyuda texto={ayudaPresupuestado} etiqueta={t("masInformacion")} />
                </span>
              </th>
              <th className="w-48 px-4 py-3 text-right font-medium">
                <span className="inline-flex items-center justify-end gap-1">
                  {t("colEjecutado")}
                  <TooltipAyuda texto={t("ejecutadoAyuda")} etiqueta={t("masInformacion")} />
                </span>
              </th>
              <th className="w-48 px-4 py-3 text-right font-medium">
                <span className="inline-flex items-center justify-end gap-1">
                  {t("colResultado")}
                  <TooltipAyuda
                    texto={esGasto ? t("resultadoAyudaGasto") : t("resultadoAyudaIngreso")}
                    etiqueta={t("masInformacion")}
                  />
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {filasCalculadas.map((fila) => {
              const nombreMes = t(`meses.${fila.mes}` as never);
              const abierto = abiertos.has(fila.mes);
              return (
                <Fragment key={fila.mes}>
                  <tr className={cn("transition-colors hover:bg-muted/30", abierto && "bg-muted/20")}>
                    <td className="px-2 py-1.5 font-medium text-tinta">
                      {/* Botón propio y no clic en la fila: en captura la fila lleva un input. */}
                      <button
                        type="button"
                        aria-expanded={abierto}
                        aria-label={
                          abierto
                            ? t("ocultarCuentasMes", { mes: nombreMes })
                            : t("verCuentasMes", { mes: nombreMes })
                        }
                        onClick={() => alternarMes(fila.mes)}
                        className="flex min-h-9 w-full items-center gap-1.5 rounded-control px-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-500/30"
                      >
                        {abierto ? (
                          <ChevronDown className="size-4 shrink-0 text-tinta-2" aria-hidden />
                        ) : (
                          <ChevronRight className="size-4 shrink-0 text-tinta-3" aria-hidden />
                        )}
                        <span>{nombreMes}</span>
                      </button>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {editable ? (
                        <Input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          aria-label={`${t("colPresupuestado")} · ${nombreMes}`}
                          value={valores[fila.mes] ?? ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            setValores((prev) => ({ ...prev, [fila.mes]: v }));
                            setError(null);
                          }}
                          className="ml-auto max-w-[180px] text-right font-mono text-xs tabular-nums"
                        />
                      ) : (
                        <span className="font-mono font-medium tabular-nums text-tinta">
                          {formatearMonto(fila.presupuestado.toFixed(2), "DOP")}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                      {formatearMonto(fila.ejecutado.toFixed(2), "DOP")}
                    </td>
                    <td
                      className={cn(
                        "whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold tabular-nums",
                        claseResultado(fila.resultado, esGasto, "text-tinta-2"),
                      )}
                    >
                      {formatearMonto(fila.resultado.toFixed(2), "DOP")}
                    </td>
                  </tr>
                  {abierto &&
                    (fila.cuentas.length === 0 ? (
                      <tr className="border-t-0 bg-muted/20">
                        <td colSpan={4} className="py-2 pr-4 pl-12 text-xs text-tinta-3">
                          {t("sinCuentasMes")}
                        </td>
                      </tr>
                    ) : (
                      // Filas de la misma tabla para que cada monto caiga bajo «Ejecutado».
                      fila.cuentas.map((c) => (
                        <tr key={c.cuentaId} className="bg-muted/20 text-xs">
                          <td colSpan={2} className="py-1.5 pr-4 pl-12 text-tinta">
                            {c.nombre}
                          </td>
                          <td className="whitespace-nowrap px-4 py-1.5 text-right font-mono tabular-nums text-tinta-2">
                            {formatearMonto(c.monto.toFixed(2), "DOP")}
                          </td>
                          <td />
                        </tr>
                      ))
                    ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-linea bg-muted/30">
            <tr>
              <td className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-tinta-2">
                {t("totalAnual")}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-tinta">
                {formatearMonto(totales.totalPres.toFixed(2), "DOP")}
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-tinta">
                {formatearMonto(totales.totalEjec.toFixed(2), "DOP")}
              </td>
              <td
                className={cn(
                  "whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums",
                  claseResultado(totales.totalRes, esGasto, "text-tinta"),
                )}
              >
                {formatearMonto(totales.totalRes.toFixed(2), "DOP")}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Confirmación antes de guardar: Presupuestado queda bloqueado para siempre */}
      <Dialog
        open={confirmarAbierto}
        onOpenChange={(open) => {
          if (!guardando) setConfirmarAbierto(open);
        }}
      >
        <DialogContent className="md:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="size-4 text-marca-600" />
              {t("confirmarGuardadoTitulo")}
            </DialogTitle>
            <DialogDescription>
              {t("confirmarGuardadoDesc", {
                area: tipo.nombre,
                total: formatearMonto(totales.totalPres.toFixed(2), "DOP"),
              })}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 border-t border-linea pt-4">
            <Button
              type="button"
              variant="ghost"
              disabled={guardando}
              onClick={() => setConfirmarAbierto(false)}
            >
              {t("cancelar")}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={guardando}
              cargando={guardando}
              onClick={confirmarGuardadoMensual}
            >
              {guardando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {t("confirmarYBloquear")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
