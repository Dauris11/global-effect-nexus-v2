"use client";

import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/app/status-badge";
import { DialogoAnularRetencion } from "@/components/contabilidad/retenciones/dialogo-anular";
import type { ComprobanteRetencionItem } from "@/server/contabilidad/retenciones/consultas";

import { Paginado } from "@/components/app/paginado";
export function ListaRetenciones({ retenciones, puedeAnular }: { retenciones: ComprobanteRetencionItem[]; puedeAnular: boolean }) {
  const t = useTranslations("contab.retenciones");

  if (retenciones.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-linea p-8 text-center text-sm text-muted-foreground dark:border-linea">
        {t("sinComprobantes")}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs dark:border-linea dark:bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-linea text-xs font-medium text-muted-foreground uppercase tracking-wider dark:border-linea dark:text-tinta-3">
          <tr>
            <th className="px-4 py-3">{t("secuencia")}</th>
            <th className="px-4 py-3">{t("fecha")}</th>
            <th className="px-4 py-3">{t("proveedor")}</th>
            <th className="px-4 py-3">{t("factura")}</th>
            <th className="px-4 py-3 text-right">{t("montoFacturado")}</th>
            <th className="px-4 py-3 text-right">{t("itbisRetenido")}</th>
            <th className="px-4 py-3 text-right">{t("isrRetenido")}</th>
            <th className="px-4 py-3 text-right">{t("totalRetenido")}</th>
            <th className="px-4 py-3">{t("estado")}</th>
            {puedeAnular && <th className="px-4 py-3"><span className="sr-only">{t("anular.boton")}</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          <Paginado>{retenciones.map((r) => {
            const totalRet = r.itbisRetenido + r.isrRetenido;
            return (
              <tr key={r.id} className="hover:bg-muted/50 dark:hover:bg-surface-2">
                <td className="px-4 py-3 font-mono font-medium text-tinta dark:text-tinta">
                  {r.secuenciaInterna}
                </td>
                <td className="px-4 py-3 text-xs text-tinta-2 dark:text-tinta-3">{r.fechaEmision}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-tinta dark:text-tinta">{r.proveedorNombre}</div>
                  <div className="font-mono text-xs text-muted-foreground">{r.proveedorRnc}</div>
                </td>
                <td className="px-4 py-3 text-xs text-tinta-2 dark:text-tinta-3">
                  <div>FP-{String(r.facturaNumero).padStart(5, "0")}</div>
                  <div className="font-mono text-tinta-3">{r.ncfFactura || t("sinNcf")}</div>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs">
                  {r.montoFacturado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-tinta-2 dark:text-tinta-2">
                  {r.itbisRetenido.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                  {r.tasaItbisRetenido > 0 && (
                    <span className="ml-1 text-[10px] text-tinta-3">
                      ({Math.round(r.tasaItbisRetenido * 100)}%)
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-tinta-2 dark:text-tinta-2">
                  {r.isrRetenido.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                  {r.tasaIsrRetenido > 0 && (
                    <span className="ml-1 text-[10px] text-tinta-3">
                      ({Math.round(r.tasaIsrRetenido * 100)}%)
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono font-bold text-marca-600 dark:text-marca-400">
                  RD$ {totalRet.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.estado} />
                  {r.motivoAnulacion && <div className="mt-1 max-w-56 text-xs text-muted-foreground">{r.motivoAnulacion}</div>}
                </td>
                {puedeAnular && <td className="px-2 py-3 text-right">{r.estado === "emitido" && <DialogoAnularRetencion id={r.id} secuencia={r.secuenciaInterna} />}</td>}
              </tr>
            );
          })}</Paginado>
        </tbody>
      </table>
    </div>
  );
}
