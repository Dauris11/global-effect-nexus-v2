"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, Info, Loader2, Lock, Save } from "lucide-react";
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
import { Link, useRouter } from "@/i18n/navigation";
import { redondear } from "@/lib/contabilidad/cajas";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { cn } from "@/lib/utils";
import { guardarPresupuestoMensualAction } from "@/server/contabilidad/presupuesto/acciones";
import type { DetalleMensualArea } from "@/server/contabilidad/presupuesto/consultas";

/**
 * Nivel 4 del módulo de Presupuesto: Vista detallada mensual (12 meses: Enero a Diciembre).
 *
 * Columnas exactas:
 *   1. Mes (Enero a Diciembre)
 *   2. Presupuestado (captura inicial; bloqueado de forma permanente tras el primer guardado)
 *   3. Ejecutado (calculado dinámicamente desde las cuentas contables asignadas al área por mes/año)
 *   4. Resultado (Presupuestado - Ejecutado)
 *
 * Incluye fila de totales anuales al pie de la tabla.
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

  const { general, presupuestoId, tipo, bloqueado, guardadoEn, guardadoPor } = detalle;
  const editable = !bloqueado && puedeRegistrar;

  const [valores, setValores] = useState<Record<number, string>>(() => {
    const mapa: Record<number, string> = {};
    for (const m of detalle.meses) {
      mapa[m.mes] = m.presupuestado > 0 ? m.presupuestado.toFixed(2) : "";
    }
    return mapa;
  });

  const [confirmarAbierto, setConfirmarAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filasCalculadas = useMemo(() => {
    return detalle.meses.map((m) => {
      const pres = editable
        ? Math.max(0, redondear(Number(valores[m.mes]) || 0))
        : m.presupuestado;
      const ejec = m.ejecutado;
      const resultado = redondear(pres - ejec);
      return {
        mes: m.mes,
        presupuestado: pres,
        ejecutado: ejec,
        resultado,
      };
    });
  }, [detalle.meses, editable, valores]);

  const totales = useMemo(() => {
    const totalPres = redondear(
      filasCalculadas.reduce((acc, f) => acc + f.presupuestado, 0),
    );
    const totalEjec = redondear(
      filasCalculadas.reduce((acc, f) => acc + f.ejecutado, 0),
    );
    const totalRes = redondear(totalPres - totalEjec);
    return { totalPres, totalEjec, totalRes };
  }, [filasCalculadas]);

  async function confirmarGuardadoMensual() {
    setError(null);
    setGuardando(true);
    try {
      const res = await guardarPresupuestoMensualAction({
        presupuestoId,
        tipoId: tipo.id,
        meses: filasCalculadas.map((f) => ({
          mes: f.mes,
          presupuestado: f.presupuestado,
        })),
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

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-tinta-2">
          <Link href={`/contabilidad/presupuesto/${general.id}/gasto`}>
            <ChevronLeft className="size-4" />
            {t("volverGasto", { titulo: general.titulo, anio: String(general.anio) })}
          </Link>
        </Button>

        <PageHeader
          title={tipo.nombre}
          subtitle={t("detalleMensualSubtitulo", {
            titulo: general.titulo,
            anio: String(general.anio),
          })}
          secondaryActions={
            bloqueado ? (
              <StatusBadge status="cerrado" label={t("bloqueadoEtiqueta")} />
            ) : (
              <StatusBadge status="pendiente" label={t("capturaAbierta")} />
            )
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

      {/* Cuentas contables vinculadas al área */}
      <div className="rounded-card border border-linea bg-card p-4 shadow-card space-y-2.5">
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

      {/* Aviso de bloqueo */}
      {bloqueado ? (
        <div className="flex items-start gap-2.5 rounded-control border border-linea bg-muted/30 px-4 py-3 text-xs text-tinta-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-tinta-3" />
          <span>
            {guardadoPor && guardadoEn
              ? t("avisoBloqueadoConFecha", { usuario: guardadoPor, fecha: guardadoEn })
              : t("avisoBloqueado")}
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-control border border-marca-200 bg-marca-50/60 px-4 py-3 text-xs text-marca-900">
          <Info className="mt-0.5 size-4 shrink-0 text-marca-700" />
          <span>{t("avisoPrimerGuardado")}</span>
        </div>
      )}

      {error && <AvisoError>{error}</AvisoError>}

      {/* Tabla mensual de 12 meses (Enero a Diciembre) */}
      <div className="overflow-x-auto rounded-card border border-linea bg-card shadow-card">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-linea bg-muted/30 text-xs uppercase tracking-wider text-tinta-2">
            <tr>
              <th className="w-44 px-4 py-3 font-medium">{t("colMes")}</th>
              <th className="w-52 px-4 py-3 text-right font-medium">
                {t("colPresupuestado")}
              </th>
              <th className="w-48 px-4 py-3 text-right font-medium">
                {t("colEjecutado")}
              </th>
              <th className="w-48 px-4 py-3 text-right font-medium">
                {t("colResultado")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {filasCalculadas.map((fila) => {
              const negativo = fila.resultado < -0.005;
              const positivo = fila.resultado > 0.005;
              return (
                <tr key={fila.mes} className="transition-colors hover:bg-muted/30">
                  <td className="px-4 py-2.5 font-medium text-tinta">
                    {t(`meses.${fila.mes}` as never)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {editable ? (
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        aria-label={`${t("colPresupuestado")} · ${t(`meses.${fila.mes}` as never)}`}
                        value={valores[fila.mes] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setValores((prev) => ({ ...prev, [fila.mes]: v }));
                          setError(null);
                        }}
                        className="ml-auto h-8 max-w-[180px] text-right font-mono text-xs tabular-nums"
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
                      negativo
                        ? "text-status-danger-fg"
                        : positivo
                          ? "text-status-success-fg"
                          : "text-tinta-2",
                    )}
                  >
                    {formatearMonto(fila.resultado.toFixed(2), "DOP")}
                  </td>
                </tr>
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
                  totales.totalRes < -0.005
                    ? "text-status-danger-fg"
                    : totales.totalRes > 0.005
                      ? "text-status-success-fg"
                      : "text-tinta",
                )}
              >
                {formatearMonto(totales.totalRes.toFixed(2), "DOP")}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Modal de confirmación antes de guardar y bloquear Presupuestado permanentemente */}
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
              {guardando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {t("confirmarYBloquear")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
