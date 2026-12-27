"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FileText, Download, CheckCircle2, DollarSign, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import { ModalDesgloseEfectivo } from "@/components/contabilidad/cajas/modal-desglose-efectivo";
import { AsientoPrevio } from "./asiento-previo";
import type { NominaDetallada } from "@/server/contabilidad/nomina/consultas";
import type { DesglosePedido } from "@/server/contabilidad/nomina/desembolso";
import {
  aprobarNomina,
  pagarNomina,
  obtenerDetalleNominaAccion,
  generarTxtTssAccion,
  reenviarVolantesNominaAccion,
} from "@/server/contabilidad/nomina/acciones";

export function DialogoDetalleNomina({
  nominaId,
  codigo,
  cuentasBanco,
  cuentaOrigenInicialId,
  puedeAprobar,
}: {
  nominaId: string;
  codigo: string;
  cuentasBanco: Array<{ id: string; codigo: string; nombre: string }>;
  cuentaOrigenInicialId?: string | null;
  puedeAprobar: boolean;
}) {
  const t = useTranslations("contab.nomina");
  const tc = useTranslations("contab.cxp");
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [nomina, setNomina] = useState<NominaDetallada | null>(null);
  const [cuentaBancoSeleccionada, setCuentaBancoSeleccionada] = useState(
    cuentaOrigenInicialId || cuentasBanco[0]?.id || "",
  );
  const [error, setError] = useState<string | null>(null);
  // Pagar desde una caja: el servidor pide con qué billetes sale y la ventana los cuenta.
  const [pedido, setPedido] = useState<DesglosePedido | null>(null);
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [avisoVolantes, setAvisoVolantes] = useState<string | null>(null);

  const cargarDetalle = async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await obtenerDetalleNominaAccion(nominaId);
      setNomina(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al cargar nómina");
    } finally {
      setCargando(false);
    }
  };

  const handleDescargarTss = async () => {
    try {
      const { nombreArchivo, contenido } = await generarTxtTssAccion(nominaId);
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
      setError(err instanceof Error ? err.message : "Error al generar TXT TSS");
    }
  };

  const handleAprobar = async () => {
    setProcesandoAccion(true);
    setError(null);
    try {
      const res = await aprobarNomina(nominaId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      await cargarDetalle();
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al aprobar nómina");
    } finally {
      setProcesandoAccion(false);
    }
  };

  const handlePagar = async (conteos: { denominacion: number; cantidad: number }[] = []) => {
    const cuentaElegida = cuentaBancoSeleccionada || cuentasBanco[0]?.id || "";
    if (!cuentaElegida) {
      setError("Selecciona una cuenta bancaria o caja para el desembolso.");
      return;
    }
    setProcesandoAccion(true);
    setError(null);
    setAvisoVolantes(null);
    try {
      const res = await pagarNomina(nominaId, cuentaElegida, conteos);
      if (!res.ok) {
        if (res.desglose) {
          setCantidades({});
          setPedido(res.desglose);
        } else {
          setError(res.error);
        }
        return;
      }
      setPedido(null);
      setAbierto(false);
      router.push("/contabilidad/nomina/historico");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al pagar nómina");
    } finally {
      setProcesandoAccion(false);
    }
  };

  const handleEnviarVolantes = async () => {
    setProcesandoAccion(true);
    setError(null);
    setAvisoVolantes(null);
    try {
      const res = await reenviarVolantesNominaAccion(nominaId);
      setAvisoVolantes(t("volantesEnviados", { enviados: res.enviados }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al enviar volantes");
    } finally {
      setProcesandoAccion(false);
    }
  };

  return (
    <Dialog
      open={abierto}
      onOpenChange={(v) => {
        setAbierto(v);
        if (v) {
          if (cuentaOrigenInicialId) {
            setCuentaBancoSeleccionada(cuentaOrigenInicialId);
          }
          cargarDetalle();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 whitespace-nowrap">
          <FileText className="size-4" />
          {t("verDetalle")}
        </Button>
      </DialogTrigger>

      <DialogContent className="w-[95vw] md:w-[95vw] md:max-w-[1380px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle>{t("detalleTitulo", { codigo })}</DialogTitle>
          </div>
        </DialogHeader>

        {error && (
          <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive dark:bg-destructive/20">
            {error}
          </div>
        )}

        {avisoVolantes && (
          <div className="rounded-md border border-linea bg-muted p-3 text-xs font-medium text-tinta">
            {avisoVolantes}
          </div>
        )}

        {cargando ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-marca-500" />
          </div>
        ) : nomina ? (
          <div className="space-y-6">
            {/* Resumen numérico */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-linea bg-muted/50 p-3 dark:border-linea dark:bg-surface-2">
                <div className="text-xs text-muted-foreground">{t("devengado")}</div>
                <div className="text-base font-semibold tabular-nums text-tinta dark:text-tinta">
                  RD$ {nomina.total_devengado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="rounded-xl border border-linea bg-muted/50 p-3 dark:border-linea dark:bg-surface-2">
                <div className="text-xs text-muted-foreground">TSS (AFP+SFS) Empleado</div>
                <div className="text-base font-semibold tabular-nums text-tinta dark:text-tinta">
                  RD${" "}
                  {(nomina.total_afp_empleado + nomina.total_sfs_empleado).toLocaleString("es-DO", {
                    minimumFractionDigits: 2,
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-linea bg-muted/50 p-3 dark:border-linea dark:bg-surface-2">
                <div className="text-xs text-muted-foreground">{t("isr")}</div>
                <div className="text-base font-semibold tabular-nums text-tinta dark:text-tinta">
                  RD$ {nomina.total_isr_empleado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="rounded-xl border border-marca-500/20 bg-marca-500/5 p-3">
                <div className="text-xs font-medium text-marca-700">{t("neto")}</div>
                <div className="text-base font-bold tabular-nums text-marca-700">
                  RD$ {nomina.total_neto.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* Tabla de líneas por empleado */}
            <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs dark:border-linea dark:bg-card">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-linea font-medium text-muted-foreground uppercase tracking-wider dark:border-linea dark:text-tinta-3">
                  <tr>
                    <th className="px-3 py-2.5">Empleado</th>
                    <th className="px-3 py-2.5">Centro Costo</th>
                    <th className="px-3 py-2.5 text-right">{t("devengado")}</th>
                    <th className="px-3 py-2.5 text-right">AFP (2.87%)</th>
                    <th className="px-3 py-2.5 text-right">SFS (3.04%)</th>
                    <th className="px-3 py-2.5 text-right">ISR</th>
                    <th className="px-3 py-2.5 text-right font-bold">{t("neto")}</th>
                    <th className="px-3 py-2.5 text-right text-tinta-3">TSS Patronal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {nomina.lineas.map((l) => (
                    <tr key={l.id} className="hover:bg-muted/50 dark:hover:bg-surface-2">
                      <td className="px-3 py-2">
                        <div className="font-medium text-tinta dark:text-tinta">
                          {l.empleado_nombre}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {l.codigo_empleado} · {l.empleado_identificacion}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-tinta-2 dark:text-tinta-3">
                        {l.centro_costo_nombre}
                      </td>
                      <td
                        className={
                          l.vacaciones_bruto > 0 || l.tardanzas_descuento > 0
                            ? "bg-status-danger-bg px-3 py-2 text-right font-semibold tabular-nums text-status-danger-fg"
                            : "px-3 py-2 text-right tabular-nums"
                        }
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          <span>
                            {l.total_devengado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                          </span>
                          {(l.vacaciones_bruto > 0 || l.tardanzas_descuento > 0) && (
                            <TooltipAyuda
                              texto={[
                                l.vacaciones_bruto > 0 && l.tardanzas_descuento > 0
                                  ? t("generacion.tooltipAjustesMixtosTitulo")
                                  : l.tardanzas_descuento > 0
                                    ? t("generacion.tooltipTardanzasTitulo")
                                    : t("generacion.tooltipVacacionesTitulo"),
                                t("generacion.tooltipVacacionesBase", {
                                  monto: `RD$ ${l.salario_base.toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
                                }),
                                ...(l.tardanzas_descuento > 0
                                  ? [
                                      t("generacion.tooltipTardanzasDescuento", {
                                        horas: l.tardanzas_horas.toFixed(2),
                                        monto: `RD$ ${l.tardanzas_descuento.toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
                                      }),
                                    ]
                                  : []),
                                ...(l.vacaciones_bruto > 0
                                  ? [
                                      t("generacion.tooltipVacacionesAnticipo", {
                                        dias: l.vacaciones_dias,
                                        monto: `RD$ ${l.vacaciones_bruto.toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
                                      }),
                                    ]
                                  : []),
                                t("generacion.tooltipVacacionesRestante", {
                                  monto: `RD$ ${l.total_devengado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}`,
                                }),
                              ]}
                              etiqueta={
                                l.tardanzas_descuento > 0 && l.vacaciones_bruto === 0
                                  ? t("generacion.tooltipTardanzasTitulo")
                                  : t("generacion.tooltipVacacionesTitulo")
                              }
                              className="text-status-danger-fg hover:bg-status-danger-border/30 hover:text-status-danger-fg"
                            />
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-tinta-2">
                        {l.deduccion_afp.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-tinta-2">
                        {l.deduccion_sfs.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-tinta-2">
                        {l.deduccion_isr.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-marca-700">
                        {l.neto_a_pagar.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-tinta-3">
                        {(
                          l.aporte_afp_patronal +
                          l.aporte_sfs_patronal +
                          l.aporte_srl_patronal +
                          l.aporte_infotep_patronal
                        ).toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-linea bg-surface-2 font-semibold text-tinta">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5 text-xs uppercase tracking-wider text-tinta-2">
                      {t("generacion.totales")}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {nomina.total_devengado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {nomina.total_afp_empleado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {nomina.total_sfs_empleado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {nomina.total_isr_empleado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-marca-700">
                      {nomina.total_neto.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                      {nomina.total_costo_patronal.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* El asiento del pago, calculado por códigos de transacción (no escribe nada) */}
            {(nomina.estado === "borrador" || nomina.estado === "aprobada") && (
              <AsientoPrevio
                nominaId={nominaId}
                cuentaBancoId={cuentaBancoSeleccionada || null}
              />
            )}

            {/* Opciones de pago si está aprobada */}
            {nomina.estado === "aprobada" && cuentasBanco.length > 0 && (
              <div className="flex flex-col gap-3 rounded-xl border border-linea bg-muted/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs font-semibold text-tinta dark:text-tinta">
                    {t("bancoDesembolso")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={cuentaBancoSeleccionada}
                    onChange={(e) => setCuentaBancoSeleccionada(e.target.value)}
                    className="campo"
                  >
                    {cuentasBanco.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.codigo} — {b.nombre}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    onClick={() => handlePagar()}
                    disabled={procesandoAccion}
                    size="sm"
                  >
                    {procesandoAccion ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <DollarSign className="mr-1 h-3.5 w-3.5" />
                    )}
                    {t("confirmarPago")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {pedido && (
          <ModalDesgloseEfectivo
            abierto
            onOpenChange={(v) => !v && !procesandoAccion && setPedido(null)}
            titulo={tc("tituloDesglosePago", { caja: pedido.caja })}
            etiquetaObjetivo={tc("montoAPagar")}
            etiquetaConfirmar={t("confirmarPago")}
            moneda="DOP"
            montoObjetivo={pedido.monto}
            modo="egreso"
            desgloseDisponible={pedido.disponible}
            cantidades={cantidades}
            onCambiarCantidad={(denominacion, cantidad) => setCantidades((c) => ({ ...c, [denominacion]: cantidad }))}
            guardando={procesandoAccion}
            errorExterno={error}
            onConfirmar={handlePagar}
          />
        )}

        <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDescargarTss}
            className="text-tinta-2 dark:text-tinta"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {t("descargarTss")}
          </Button>

          <div className="flex flex-wrap gap-2">
            {nomina?.estado === "pagada" && (
              <Button
                type="button"
                variant="outline"
                onClick={handleEnviarVolantes}
                disabled={procesandoAccion}
                size="sm"
              >
                {procesandoAccion ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="mr-1.5 h-3.5 w-3.5" />
                )}
                {t("enviarVolantes")}
              </Button>
            )}
            {nomina?.estado === "borrador" && puedeAprobar && (
              <Button
                type="button"
                onClick={handleAprobar}
                disabled={procesandoAccion}
                size="sm"
              >
                {procesandoAccion ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                {t("aprobar")}
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setAbierto(false)}>
              {t("cerrar")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
