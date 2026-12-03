"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";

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
        (acc, l) => ({
          salario_base: acc.salario_base + l.salario_base,
          deduccion_sfs: acc.deduccion_sfs + l.deduccion_sfs,
          deduccion_afp: acc.deduccion_afp + l.deduccion_afp,
          deduccion_isr: acc.deduccion_isr + l.deduccion_isr,
          aporte_sfs_patronal: acc.aporte_sfs_patronal + l.aporte_sfs_patronal,
          aporte_afp_patronal: acc.aporte_afp_patronal + l.aporte_afp_patronal,
          aporte_srl_patronal: acc.aporte_srl_patronal + l.aporte_srl_patronal,
          aporte_infotep_patronal: acc.aporte_infotep_patronal + l.aporte_infotep_patronal,
        }),
        {
          salario_base: 0,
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
          {lineas.map((l) => (
            <tr key={l.id} className="hover:bg-surface-2/50">
              <td className="whitespace-nowrap px-3 py-2.5 font-mono font-medium text-tinta">
                {l.codigo_empleado}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-tinta">{l.nombres}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-tinta">{l.apellidos}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta">
                {formatoMonto(l.salario_base)}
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
          ))}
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
              {formatoMonto(totales.salario_base)}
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
