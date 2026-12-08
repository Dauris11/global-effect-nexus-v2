"use client";

import { AlertCircle, ChevronLeft, ChevronRight, Lock, PieChart, Settings } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { TarjetaGraficoPresupuestoVsEjecutado } from "@/components/contabilidad/reportes/panel-graficos-contabilidad";
import { Button } from "@/components/ui/button";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { Link, useRouter } from "@/i18n/navigation";
import { formatearMonto } from "@/lib/contabilidad/formato";
import type { CategoriaPresupuesto } from "@/lib/contabilidad/presupuesto";
import { cn } from "@/lib/utils";
import type { ResumenPresupuesto } from "@/server/contabilidad/presupuesto/consultas";

/**
 * Barra de porcentaje ejecutado. Pasar del 100 % es una alerta en gasto (se gastó
 * de más) pero no en ingreso (se cobró de más), así que solo el gasto se pinta
 * como peligro al excederse.
 */
function BarraPorciento({
  porcentaje,
  ejecutado,
  categoria,
  sinPresupuestoTexto,
}: {
  porcentaje: number | null;
  ejecutado: number;
  categoria: CategoriaPresupuesto;
  sinPresupuestoTexto: string;
}) {
  const tieneEjecucionSinPresupuesto = porcentaje === null && ejecutado > 0;
  const valorAncho = tieneEjecucionSinPresupuesto
    ? 100
    : porcentaje === null
      ? 0
      : Math.max(0, Math.min(100, porcentaje));

  const excedido =
    tieneEjecucionSinPresupuesto || (porcentaje !== null && porcentaje > 100);
  const alerta = categoria === "gasto" && excedido;
  const cerca = categoria === "gasto" && porcentaje !== null && porcentaje >= 85;

  const colorBarra = alerta
    ? "bg-status-danger"
    : cerca
      ? "bg-status-warning"
      : "bg-marca-500";

  const etiqueta = tieneEjecucionSinPresupuesto
    ? sinPresupuestoTexto
    : porcentaje === null
      ? "0.0%"
      : `${porcentaje.toFixed(1)}%`;

  return (
    <div className="flex items-center gap-3">
      <div className="h-2.5 min-w-[110px] flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", colorBarra)}
          style={{ width: `${valorAncho}%` }}
        />
      </div>
      {/* Gasto sin presupuesto: con icono y el texto entero (antes cabía en 64 px y se cortaba). */}
      <span
        className={cn(
          "inline-flex items-center justify-end gap-1 text-right font-mono text-xs font-semibold tabular-nums",
          tieneEjecucionSinPresupuesto ? "whitespace-nowrap" : "w-16",
          alerta ? "text-status-danger-fg" : "text-tinta",
        )}
      >
        {alerta && <AlertCircle aria-hidden className="size-4 shrink-0" />}
        {etiqueta}
      </span>
    </div>
  );
}

/**
 * Nivel 3 del módulo de Presupuesto: vista por áreas de un presupuesto de gasto o
 * de ingreso. Carga todos los tipos configurados para la categoría; al hacer clic
 * en un área se abre su detalle de 12 meses.
 */
export function VistaPresupuestoAreas({ resumen }: { resumen: ResumenPresupuesto }) {
  const t = useTranslations("contab.presupuesto");
  const router = useRouter();
  const { general, categoria, areas, totalPresupuestado, totalEjecutado, porcentajeTotal } =
    resumen;
  const esGasto = categoria === "gasto";

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-tinta-2">
          <Link href={`/contabilidad/presupuesto/${general.id}`}>
            <ChevronLeft className="size-4" />
            {general.titulo} ({general.anio})
          </Link>
        </Button>

        <PageHeader
          title={
            <span className="inline-flex items-center gap-1.5">
              {esGasto ? t("presupuestoGasto") : t("presupuestoIngreso")}
              <TooltipAyuda
                texto={esGasto ? t("areasAyuda") : t("areasAyudaIngreso")}
                etiqueta={t("masInformacion")}
              />
            </span>
          }
          subtitle={t("areasSubtitulo", {
            titulo: general.titulo,
            anio: String(general.anio),
          })}
          secondaryActions={
            <Button asChild variant="outline" size="md">
              <Link href={`/contabilidad/configuracion?tab=presupuesto&categoria=${categoria}`}>
                <Settings className="size-4" />
                {t("configurarTipos")}
              </Link>
            </Button>
          }
        />
      </div>

      {areas.length === 0 ? (
        <EmptyState
          icon={PieChart}
          title={esGasto ? t("sinAreasGastoTitulo") : t("sinAreasIngresoTitulo")}
          description={t("sinAreasGastoDesc")}
          action={
            <Button asChild variant="primary" size="md">
              <Link href={`/contabilidad/configuracion?tab=presupuesto&categoria=${categoria}`}>
                <Settings className="size-4" />
                {t("irAConfiguracion")}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <TarjetaGraficoPresupuestoVsEjecutado
            categoria={categoria}
            presupuestoTitulo={`${general.titulo} (${general.anio})`}
            areas={areas.map((a) => ({
              area: a.area,
              presupuestado: a.totalPresupuestado,
              ejecutado: a.totalEjecutado,
            }))}
            totalPresupuestado={totalPresupuestado}
            totalEjecutado={totalEjecutado}
          />

          <div className="overflow-x-auto rounded-card border border-linea bg-card shadow-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-linea bg-muted/30 text-xs uppercase tracking-wider text-tinta-2">
              <tr>
                <th className="px-4 py-3 font-medium">{t("colArea")}</th>
                <th className="w-44 whitespace-nowrap px-4 py-3 text-right font-medium">
                  {t("colTotalPresupuestado")}
                </th>
                <th className="w-44 whitespace-nowrap px-4 py-3 text-right font-medium">
                  {t("colTotalEjecutado")}
                </th>
                <th className="w-64 whitespace-nowrap px-4 py-3 font-medium">
                  {t("colBarraPorciento")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {areas.map((fila) => {
                const href = `/contabilidad/presupuesto/${general.id}/${categoria}/${fila.tipoId}`;
                return (
                  <tr
                    key={fila.tipoId}
                    onClick={() => router.push(href)}
                    className="cursor-pointer transition-colors hover:bg-muted/40"
                  >
                    <td className="px-4 py-3.5">
                      <Link
                        href={href}
                        onClick={(e) => e.stopPropagation()}
                        className="group flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="flex items-center gap-2 font-semibold text-tinta group-hover:text-marca-700">
                            <span className="truncate">{fila.area}</span>
                            {fila.bloqueado && (
                              <Lock
                                className="size-3.5 shrink-0 text-tinta-3"
                                aria-label={t("bloqueadoEtiqueta")}
                              />
                            )}
                          </span>
                          <span className="block text-xs text-tinta-3">
                            {t("cuentasVinculadasCount", {
                              n: String(fila.cuentas.length),
                            })}
                          </span>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-tinta-3 transition-transform group-hover:translate-x-0.5 group-hover:text-marca-600" />
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-medium tabular-nums text-tinta">
                      {formatearMonto(fila.totalPresupuestado.toFixed(2), "DOP")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-medium tabular-nums text-tinta">
                      {formatearMonto(fila.totalEjecutado.toFixed(2), "DOP")}
                    </td>
                    <td className="px-4 py-3.5">
                      <BarraPorciento
                        porcentaje={fila.porcentaje}
                        ejecutado={fila.totalEjecutado}
                        categoria={categoria}
                        sinPresupuestoTexto={t("sinPresupuestoCorto")}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-linea bg-muted/30">
              <tr>
                <td className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-tinta-2">
                  {t("totalGeneral")}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-tinta">
                  {formatearMonto(totalPresupuestado.toFixed(2), "DOP")}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-tinta">
                  {formatearMonto(totalEjecutado.toFixed(2), "DOP")}
                </td>
                <td className="px-4 py-3.5">
                  <BarraPorciento
                    porcentaje={porcentajeTotal}
                    ejecutado={totalEjecutado}
                    categoria={categoria}
                    sinPresupuestoTexto={t("sinPresupuestoCorto")}
                  />
                </td>
              </tr>
            </tfoot>
          </table>
          </div>
        </div>
      )}
    </div>
  );
}
