"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";

import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import type { NominaLineaDetalle } from "@/server/contabilidad/nomina/consultas";

function formatoMonto(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Tabla de 11 columnas exactas de una corrida de nómina (compartida entre
 * Nómina activa y el detalle de Histórico para mantener 100% de paridad).
 */
export function TablaLineasNomina({ lineas }: { lineas: NominaLineaDetalle[] }) {
  const t = useTranslations("contab.nomina");

  const totales = useMemo(
    () =>
      lineas.reduce(
        (acc, l) => {
          const salarioMostrado =
            l.vacaciones_bruto > 0 || l.tardanzas_descuento > 0
              ? l.total_devengado
              : l.salario_base;
          return {
            salario_mostrado: acc.salario_mostrado + salarioMostrado,
            deduccion_sfs: acc.deduccion_sfs + l.deduccion_sfs,
            deduccion_afp: acc.deduccion_afp + l.deduccion_afp,
            deduccion_isr: acc.deduccion_isr + l.deduccion_isr,
            aporte_sfs_patronal: acc.aporte_sfs_patronal + l.aporte_sfs_patronal,
            aporte_afp_patronal: acc.aporte_afp_patronal + l.aporte_afp_patronal,
            aporte_srl_patronal: acc.aporte_srl_patronal + l.aporte_srl_patronal,
            aporte_infotep_patronal: acc.aporte_infotep_patronal + l.aporte_infotep_patronal,
          };
        },
        {
          salario_mostrado: 0,
          deduccion_sfs: 0,
          deduccion_afp: 0,
          deduccion_isr: 0,
          aporte_sfs_patronal: 0,
          aporte_afp_patronal: 0,
          aporte_srl_patronal: 0,
          aporte_infotep_patronal: 0,
        },
      ),
    [lineas],
  );

  return (
    <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-linea bg-muted text-xs font-semibold text-tinta-2">
          <tr>
            <th className="whitespace-nowrap px-3 py-3">{t("generacion.colIdEmpleado")}</th>
            <th className="whitespace-nowrap px-3 py-3">{t("generacion.colNombres")}</th>
            <th className="whitespace-nowrap px-3 py-3">{t("generacion.colApellidos")}</th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colSalarioBase")}
            </th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colSfsEmpleado")}
            </th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colAfpEmpleado")}
            </th>
            <th className="whitespace-nowrap px-3 py-3 text-right">{t("generacion.colIsr")}</th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colSfsEmpleador")}
            </th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colAfpEmpleador")}
            </th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colRlEmpleador")}
            </th>
            <th className="whitespace-nowrap px-3 py-3 text-right">
              {t("generacion.colInfotep")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-linea">
          {lineas.map((l) => {
            const tieneVacaciones = l.vacaciones_bruto > 0;
            const tieneTardanzas = l.tardanzas_descuento > 0;
            const tieneAjuste = tieneVacaciones || tieneTardanzas;
            const salarioMostrado = tieneAjuste ? l.total_devengado : l.salario_base;
            const salarioCotizableSuir = Math.max(
              0,
              Math.round((l.salario_base - l.tardanzas_descuento) * 100) / 100,
            );
            const tssDescontadoVac =
              Math.round((l.vacaciones_afp_descontado + l.vacaciones_sfs_descontado) * 100) / 100;
            const lineasTooltip: string[] = [];
            if (tieneAjuste) {
              lineasTooltip.push(
                tieneVacaciones && tieneTardanzas
                  ? t("generacion.tooltipAjustesMixtosTitulo")
                  : tieneTardanzas
                    ? t("generacion.tooltipTardanzasTitulo")
                    : t("generacion.tooltipVacacionesTitulo"),
              );
              lineasTooltip.push(
                t("generacion.tooltipVacacionesBase", { monto: formatoMonto(l.salario_base) }),
              );
              if (tieneTardanzas) {
                lineasTooltip.push(
                  t("generacion.tooltipTardanzasDescuento", {
                    horas: l.tardanzas_horas.toFixed(2),
                    monto: formatoMonto(l.tardanzas_descuento),
                  }),
                );
              }
              if (tieneVacaciones) {
                lineasTooltip.push(
                  t("generacion.tooltipVacacionesAnticipo", {
                    dias: l.vacaciones_dias,
                    monto: formatoMonto(l.vacaciones_bruto),
                  }),
                );
                lineasTooltip.push(
                  t("generacion.tooltipVacacionesTss", {
                    monto: formatoMonto(tssDescontadoVac),
                  }),
                );
              }
              lineasTooltip.push(
                t("generacion.tooltipVacacionesRestante", {
                  monto: formatoMonto(salarioMostrado),
                }),
              );
              lineasTooltip.push(
                t("generacion.tooltipSuirEfectivo", {
                  monto: formatoMonto(salarioCotizableSuir),
                }),
              );
            }

            return (
              <tr key={l.id} className="hover:bg-surface-2/50">
                <td className="whitespace-nowrap px-3 py-2.5 font-mono font-medium text-tinta">
                  {l.codigo_empleado}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-tinta">{l.nombres}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-tinta">{l.apellidos}</td>
                <td
                  className={
                    tieneAjuste
                      ? "whitespace-nowrap bg-status-danger-bg px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-status-danger-fg"
                      : "whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta"
                  }
                  title={tieneAjuste ? lineasTooltip.join(" · ") : undefined}
                >
                  <span className="inline-flex items-center justify-end gap-1.5">
                    <span>{formatoMonto(salarioMostrado)}</span>
                    {tieneAjuste && (
                      <TooltipAyuda
                        texto={lineasTooltip}
                        etiqueta={lineasTooltip[0]}
                        className="text-status-danger-fg hover:bg-status-danger-border/30 hover:text-status-danger-fg"
                      />
                    )}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.deduccion_sfs)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.deduccion_afp)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.deduccion_isr)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.aporte_sfs_patronal)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.aporte_afp_patronal)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.aporte_srl_patronal)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                  {formatoMonto(l.aporte_infotep_patronal)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t-2 border-linea bg-surface-2 font-semibold text-tinta">
          <tr>
            <td className="px-3 py-3 text-xs uppercase tracking-wider text-tinta-2">
              {t("generacion.totales")}
            </td>
            <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-tinta">
              {lineas.length}
            </td>
            <td className="px-3 py-3" />
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.salario_mostrado)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.deduccion_sfs)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.deduccion_afp)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.deduccion_isr)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.aporte_sfs_patronal)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.aporte_afp_patronal)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.aporte_srl_patronal)}
            </td>
            <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
              {formatoMonto(totales.aporte_infotep_patronal)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
