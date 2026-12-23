"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { DialogoConfirmacion } from "@/components/app/confirm-dialog";
import { AvisoError } from "@/components/contabilidad/comun";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { INSIGNIA_SEMAFORO } from "@/lib/paleta";
import { aprobarOrdenCompra, rechazarOrdenCompra } from "@/server/contabilidad/compras/acciones";
import type { OrdenCompraItem } from "@/server/contabilidad/compras/consultas";

import { Paginado } from "@/components/app/paginado";
export function ListaOrdenesCompra({
  ordenes,
  puedeAprobar,
}: {
  ordenes: OrdenCompraItem[];
  puedeAprobar: boolean;
}) {
  const t = useTranslations("contab.compras");
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [ordenRechazarId, setOrdenRechazarId] = useState<string | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleAprobar(id: string) {
    setProcesandoId(id);
    const res = await aprobarOrdenCompra(id);
    setError(res.ok ? null : (res.error ?? t("noSePudo")));
    setProcesandoId(null);
  }

  function handleRechazar(id: string) {
    setMotivoRechazo("");
    setOrdenRechazarId(id);
  }

  async function confirmarRechazar() {
    if (!ordenRechazarId || !motivoRechazo.trim()) return;
    setProcesandoId(ordenRechazarId);
    const res = await rechazarOrdenCompra(ordenRechazarId, motivoRechazo.trim());
    setError(res.ok ? null : (res.error ?? t("noSePudo")));
    setProcesandoId(null);
    setOrdenRechazarId(null);
    setMotivoRechazo("");
  }

  if (ordenes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-linea p-8 text-center text-sm text-muted-foreground dark:border-linea">
        {t("sinOrdenesCompra")}
      </div>
    );
  }

  return (
    <>
    {error && <AvisoError>{error}</AvisoError>}
    <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs dark:border-linea dark:bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-linea text-xs font-medium text-muted-foreground uppercase tracking-wider dark:border-linea dark:text-tinta-3">
          <tr>
            <th className="px-4 py-3">#</th>
            <th className="px-4 py-3">{t("fecha")}</th>
            <th className="px-4 py-3">{t("proveedor")}</th>
            <th className="px-4 py-3">{t("fondoYCategoria")}</th>
            <th className="px-4 py-3 text-right">{t("subtotal")}</th>
            <th className="px-4 py-3 text-right">{t("itbis")}</th>
            <th className="px-4 py-3 text-right">{t("total")}</th>
            <th className="px-4 py-3">{t("estado")}</th>
            {puedeAprobar && <th className="px-4 py-3 text-right">{t("acciones")}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          <Paginado>{ordenes.map((oc) => (
            <tr key={oc.id} className="hover:bg-muted/50 dark:hover:bg-surface-2">
              <td className="folio px-4 py-3">
                OC-{String(oc.numero).padStart(5, "0")}
              </td>
              <td className="px-4 py-3 text-xs text-tinta-2 dark:text-tinta-3">{oc.fecha}</td>
              <td className="px-4 py-3">
                <div className="font-medium text-tinta dark:text-tinta">{oc.proveedorNombre}</div>
                <div className="font-mono text-xs text-muted-foreground">{oc.proveedorRnc}</div>
              </td>
              <td className="px-4 py-3 text-xs text-tinta-2 dark:text-tinta-3">
                <div>{oc.fondoNombre}</div>
                <div className="text-tinta-3">{oc.categoriaNombre}</div>
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {oc.subtotal.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {oc.itbis.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
              </td>
              <td className="px-4 py-3 text-right font-mono font-bold text-tinta dark:text-tinta">
                {oc.moneda} {oc.total.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
              </td>
              <td className="px-4 py-3">
                {oc.estado === "aprobada" ? (
                  <Badge className={INSIGNIA_SEMAFORO.dentro}>
                    <Check className="mr-1 size-3" />
                    {t("aprobada")}
                  </Badge>
                ) : oc.estado === "pendiente_aprobacion" ? (
                  <Badge variant="outline" className="border-linea-fuerte bg-muted text-tinta">
                    {t("pendienteAprobacion")}
                  </Badge>
                ) : oc.estado === "rechazada" ? (
                  <Badge className={INSIGNIA_SEMAFORO.alerta}>
                    <X className="mr-1 size-3" />
                    {t("rechazada")}
                  </Badge>
                ) : (
                  <Badge variant="outline">{oc.estado}</Badge>
                )}
              </td>
              {puedeAprobar && (
                <td className="px-4 py-3 text-right">
                  {oc.estado === "pendiente_aprobacion" && (
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        title={t("aprobar")}
                        aria-label={t("aprobar")}
                        disabled={procesandoId === oc.id}
                        onClick={() => handleAprobar(oc.id)}
                      >
                        <Check className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        title={t("rechazar")}
                        aria-label={t("rechazar")}
                        disabled={procesandoId === oc.id}
                        onClick={() => handleRechazar(oc.id)}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}</Paginado>
        </tbody>
      </table>
    </div>

    <DialogoConfirmacion
      abierto={ordenRechazarId !== null}
      alCambiar={(v) => !v && setOrdenRechazarId(null)}
      titulo={t("rechazar")}
      etiquetaConfirmar={t("rechazar")}
      destructivo
      cargando={Boolean(ordenRechazarId && procesandoId === ordenRechazarId)}
      conMotivo
      etiquetaMotivo={t("indicarMotivoRechazo")}
      placeholderMotivo={t("indicarMotivoRechazo")}
      valorMotivo={motivoRechazo}
      alCambiarMotivo={setMotivoRechazo}
      alConfirmar={confirmarRechazar}
    />
    </>
  );
}
