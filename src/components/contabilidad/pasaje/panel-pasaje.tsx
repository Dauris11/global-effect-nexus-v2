"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertCircle,
  Bus,
  CheckCircle2,
  ClipboardList,
  History,
  Loader2,
  Printer,
  Wallet,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { ModalDesgloseEfectivo } from "@/components/contabilidad/cajas/modal-desglose-efectivo";
import { ControlesFondosPasaje } from "@/components/contabilidad/pasaje/controles-fondos-pasaje";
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
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "@/i18n/navigation";
import { redondear, type ConteoDenominacion } from "@/lib/contabilidad/cajas";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { fechaDdMmYyyy } from "@/lib/fechas";
import {
  entregarPasajeAction,
  rechazarPasajeAction,
} from "@/server/contabilidad/pasaje/acciones";
import type {
  FilaSolicitudPasaje,
  FondoPasajeResumen,
  OpcionBancoFondo,
  OpcionCajaFondo,
} from "@/server/contabilidad/pasaje/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Panel del módulo «Contabilidad > Pasaje» (Etapa #3):
 *   · Encabezado con 3 botones superiores: Solicitar fondo, Ver fondos y Cierre de fondo (rojo).
 *   · Pestañas Solicitudes e Historial.
 *   · Ventana de entrega con botón «Rechazar» y apertura de Desglose de Efectivo al pulsar «Entregar».
 */
export function PanelPasaje({
  solicitudes,
  historial,
  fondos,
  cajasDisponibles,
  bancosDisponibles,
  puedeRegistrar,
  tabInicial = "solicitudes",
}: {
  solicitudes: readonly FilaSolicitudPasaje[];
  historial: readonly FilaSolicitudPasaje[];
  fondos: readonly FondoPasajeResumen[];
  cajasDisponibles: readonly OpcionCajaFondo[];
  bancosDisponibles: readonly OpcionBancoFondo[];
  puedeRegistrar: boolean;
  tabInicial?: "solicitudes" | "historial";
}) {
  const t = useTranslations("contab.pasaje");
  const td = useTranslations("requests.dinamica");
  const router = useRouter();
  const avisar = useToast();

  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(null);
  const [montoEntregado, setMontoEntregado] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [abiertoDesgloseEntrega, setAbiertoDesgloseEntrega] = useState(false);
  const [cantidadesEntrega, setCantidadesEntrega] = useState<Record<number, number>>({});
  const [errorDesgloseEntrega, setErrorDesgloseEntrega] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  const fondoActivo = useMemo(
    () => fondos.find((f) => f.estado === "en_fondo") ?? null,
    [fondos],
  );
  const pendientesCount = useMemo(
    () => solicitudes.filter((s) => s.estado_pasaje === "pendiente").length,
    [solicitudes],
  );

  const disponibleFondoActivo = fondoActivo
    ? redondear(Math.max(0, (Number(fondoActivo.monto) || 0) - (Number(fondoActivo.utilizado) || 0)))
    : 0;
  const fondoControlaStock = useMemo(() => {
    if (!fondoActivo) return false;
    return fondoActivo.desglose.some((d) => d.cantidad > 0);
  }, [fondoActivo]);

  const seleccionada = solicitudes.find((f) => f.id === seleccionadaId) ?? null;
  const montoEntregadoNum = redondear(Number(montoEntregado) || 0);
  const montoValido =
    montoEntregado.trim() !== "" &&
    Number.isFinite(montoEntregadoNum) &&
    montoEntregadoNum > 0;

  function abrirModalEntrega(fila: FilaSolicitudPasaje) {
    setSeleccionadaId(fila.id);
    setMontoEntregado(fila.monto_a_entregar > 0 ? fila.monto_a_entregar.toFixed(2) : "");
    setError(null);
    setAbiertoDesgloseEntrega(false);
    setCantidadesEntrega({});
    setErrorDesgloseEntrega(null);
  }

  function imprimirComprobante(id: string) {
    window.open(`/api/contabilidad/pasaje/${id}/pdf`, "_blank", "noopener,noreferrer");
  }

  function continuarADesgloseEntrega(e: React.FormEvent) {
    e.preventDefault();
    if (!seleccionada || !montoValido) return;
    setError(null);

    if (!fondoActivo) {
      setError(t("errores.sin_fondo_activo"));
      return;
    }
    if (montoEntregadoNum > disponibleFondoActivo + 0.005) {
      setError(t("errores.fondo_insuficiente"));
      return;
    }

    setCantidadesEntrega({});
    setErrorDesgloseEntrega(null);
    setAbiertoDesgloseEntrega(true);
  }

  function confirmarEntregaConDesglose(conteos: ConteoDenominacion[]) {
    if (!seleccionada || !montoValido) return;
    setErrorDesgloseEntrega(null);

    iniciar(async () => {
      const res = await entregarPasajeAction({
        id: seleccionada.id,
        montoEntregado: montoEntregadoNum,
        desglose: conteos.map((c) => ({
          denominacion: c.denominacion,
          cantidad: c.cantidad,
        })),
      });

      if (!res.ok) {
        setErrorDesgloseEntrega(t(`errores.${res.error}` as never));
        return;
      }

      const idEntregado = seleccionada.id;
      setAbiertoDesgloseEntrega(false);
      setSeleccionadaId(null);
      setMontoEntregado("");
      setCantidadesEntrega({});
      avisar({ titulo: t("entregadoOk") });
      router.refresh();
      imprimirComprobante(idEntregado);
    });
  }

  function manejarRechazarPasaje() {
    if (!seleccionada) return;
    setError(null);

    iniciar(async () => {
      const res = await rechazarPasajeAction(seleccionada.id);
      if (!res.ok) {
        setError(t(`errores.${res.error}` as never));
        return;
      }
      setSeleccionadaId(null);
      setMontoEntregado("");
      avisar({ titulo: t("pasajeRechazadoOk") });
      router.refresh();
    });
  }

  const etiquetaPeriodo = (fila: FilaSolicitudPasaje) => {
    if (!fila.periodo_pasaje) return "-";
    const base = td(`periodos.${fila.periodo_pasaje}` as never);
    if (fila.periodo_pasaje === "semana") {
      return `${base} (×5)`;
    }
    if (fila.periodo_pasaje === "personalizado") {
      const nDias = fila.dias_pasaje?.length ?? 0;
      if (fila.multiplicar_por_dias) {
        return `${base} (×${fila.factor_periodo})`;
      }
      return `${base} (${t("montoFijoCorto", { dias: String(nDias) })})`;
    }
    return `${base} (×1)`;
  };

  const renderTabla = (
    filas: readonly FilaSolicitudPasaje[],
    esHistorial: boolean,
  ) => {
    if (filas.length === 0) {
      return (
        <EmptyState
          readOnly
          icon={esHistorial ? History : Bus}
          title={esHistorial ? t("historialVacio") : t("solicitudesVacio")}
        />
      );
    }

    return (
      <div className="overflow-x-auto rounded-card border border-linea bg-card shadow-card">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="border-b border-linea text-left text-xs font-medium uppercase tracking-wider text-tinta-2">
            <tr>
              <th className="px-4 py-3">{t("colSolicitante")}</th>
              <th className="px-4 py-3">{t("colLugar")}</th>
              <th className="px-4 py-3 text-right">{t("colMontoEntregar")}</th>
              <th className="px-4 py-3">{t("colMotivo")}</th>
              <th className="px-4 py-3">{t("colPeriodo")}</th>
              <th className="px-4 py-3">{t("colEstado")}</th>
              <th className="px-4 py-3 text-right">
                <span className="sr-only">{t("entregar")}</span>
              </th>
              <th className="px-4 py-3 text-right">
                <span className="sr-only">{t("imprimir")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            <Paginado>{filas.map((fila) => {
              const entregado = fila.estado_pasaje === "entregado";
              return (
                <tr key={fila.id} className="transition-colors hover:bg-muted/40">
                  <td className="px-4 py-3 text-tinta">
                    {fila.solicitante ? (
                      <span className="block max-w-[200px] truncate">{fila.solicitante}</span>
                    ) : (
                      <span className="text-tinta-3">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium text-tinta">
                    {fila.lugar_pasaje_otro ? td("lugarOtro") : fila.lugar_visible}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-tinta">
                    {formatearMonto(fila.monto_a_entregar.toFixed(2), fila.moneda)}
                  </td>
                  <td className="px-4 py-3 text-tinta-2">
                    <span className="block max-w-[200px] truncate">
                      {fila.lugar_pasaje_otro ? fila.motivo_visible : t("motivoPasajeFijo")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-sm font-medium tabular-nums text-tinta">
                      {formatearMonto(fila.monto_a_entregar.toFixed(2), fila.moneda)}
                    </div>
                    <div className="text-xs text-tinta-3">{etiquetaPeriodo(fila)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={fila.estado_pasaje} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant={entregado ? "outline" : "default"}
                      disabled={entregado || !puedeRegistrar || esHistorial}
                      onClick={() => abrirModalEntrega(fila)}
                    >
                      {t("entregar")}
                    </Button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!entregado}
                      onClick={() => imprimirComprobante(fila.id)}
                    >
                      <Printer aria-hidden className="size-3.5" />
                      {t("imprimir")}
                    </Button>
                  </td>
                </tr>
              );
            })}</Paginado>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <>
      <PageHeader
        title={t("titulo")}
        secondaryActions={
          <ControlesFondosPasaje
            fondos={fondos}
            fondoActivo={fondoActivo}
            cajasDisponibles={cajasDisponibles}
            bancosDisponibles={bancosDisponibles}
            pendientesCount={pendientesCount}
            puedeRegistrar={puedeRegistrar}
          />
        }
      />

      {/* Resumen compacto del fondo activo de pasaje */}
      {fondoActivo && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-linea bg-card px-4 py-3 text-sm shadow-card">
          <div className="flex flex-wrap items-center gap-2.5">
            <Wallet className="size-4 text-marca-600" />
            <span className="font-semibold text-tinta">
              {t("fondoActivoResumen", { numero: String(fondoActivo.numero) })}
            </span>
            <StatusBadge status={fondoActivo.estado} />
            <span className="text-xs text-tinta-2">
              {fondoActivo.origen === "caja"
                ? (fondoActivo.cajaNombre ?? t("origenCaja"))
                : (fondoActivo.bancoNombre ?? t("origenBanco"))}{" "}
              · {fechaDdMmYyyy(fondoActivo.fecha)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-mono text-xs tabular-nums">
            <div>
              <span className="text-tinta-3">{t("colMonto")}: </span>
              <span className="font-semibold text-tinta">
                {formatearMonto(Number(fondoActivo.monto).toFixed(2), fondoActivo.moneda)}
              </span>
            </div>
            <div>
              <span className="text-tinta-3">{t("colUtilizado")}: </span>
              <span className="font-semibold text-marca-700">
                {formatearMonto(Number(fondoActivo.utilizado).toFixed(2), fondoActivo.moneda)}
              </span>
            </div>
            <div>
              <span className="text-tinta-3">{t("disponibleFondo")}: </span>
              <span className="font-semibold text-status-success-fg">
                {formatearMonto(disponibleFondoActivo.toFixed(2), fondoActivo.moneda)}
              </span>
            </div>
          </div>
        </div>
      )}

      <Tabs defaultValue={tabInicial} className="space-y-5">
        <TabsList className="h-auto flex-wrap gap-1 p-1">
          <TabsTrigger value="solicitudes" className="gap-2">
            <ClipboardList className="size-4" />
            {t("tabSolicitudes")}
          </TabsTrigger>
          <TabsTrigger value="historial" className="gap-2">
            <History className="size-4" />
            {t("tabHistorial")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="solicitudes">
          {renderTabla(solicitudes, false)}
        </TabsContent>

        <TabsContent value="historial">
          {renderTabla(historial, true)}
        </TabsContent>
      </Tabs>

      {/* Modal de detalles, rechazo y paso a desglose de entrega de pasaje */}
      <Dialog
        open={seleccionada !== null && !abiertoDesgloseEntrega}
        onOpenChange={(open) => {
          if (!open && !guardando) {
            setSeleccionadaId(null);
            setMontoEntregado("");
            setError(null);
          }
        }}
      >
        <DialogContent className="md:max-w-2xl">
          {seleccionada && (
            <>
              <DialogHeader>
                <DialogTitle>{t("modalTitulo")}</DialogTitle>
                <DialogDescription>
                  {t("modalSubtitulo", {
                    folio: String(seleccionada.folio),
                    solicitante: seleccionada.solicitante ?? "-",
                  })}
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={continuarADesgloseEntrega} className="space-y-5 pt-1 text-sm">
                {/* Detalles completos de la solicitud */}
                <dl className="grid grid-cols-1 gap-x-5 gap-y-3 rounded-control border border-linea bg-muted/25 p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-tinta-3">{t("colSolicitante")}</dt>
                    <dd className="font-medium text-tinta">
                      {seleccionada.solicitante ?? "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-3">{t("fechaSolicitud")}</dt>
                    <dd className="font-mono text-xs font-medium text-tinta">
                      {fechaDdMmYyyy(seleccionada.creada)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-3">{t("colLugar")}</dt>
                    <dd className="font-medium text-tinta">
                      {seleccionada.lugar_pasaje_otro
                        ? td("lugarOtro")
                        : seleccionada.lugar_visible}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-3">{t("colMotivo")}</dt>
                    <dd className="font-medium text-tinta">
                      {seleccionada.lugar_pasaje_otro
                        ? seleccionada.motivo_visible
                        : t("motivoPasajeFijo")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-3">{t("colPeriodo")}</dt>
                    <dd className="font-medium text-tinta">
                      {etiquetaPeriodo(seleccionada)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tinta-3">{t("montoBase")}</dt>
                    <dd className="font-mono font-medium tabular-nums text-tinta">
                      {formatearMonto(seleccionada.monto_base.toFixed(2), seleccionada.moneda)}
                    </dd>
                  </div>
                  {seleccionada.periodo_pasaje === "personalizado" &&
                    seleccionada.dias_pasaje &&
                    seleccionada.dias_pasaje.length > 0 && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-tinta-3">{td("diasSemana")}</dt>
                        <dd className="mt-1 flex flex-wrap gap-1.5">
                          {seleccionada.dias_pasaje.map((d) => (
                            <span
                              key={d}
                              className="rounded-full border border-marca-200 bg-marca-50 px-2.5 py-0.5 text-xs font-medium text-marca-800"
                            >
                              {td(`dias.${d}` as never)}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                  {seleccionada.detalle && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-tinta-3">{t("observaciones")}</dt>
                      <dd className="whitespace-pre-line text-tinta-2">
                        {seleccionada.detalle}
                      </dd>
                    </div>
                  )}
                </dl>

                {/* Campos de monto: Monto a entregar (solo lectura) y Entregado (editable) */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pasaje-monto-entregar" className="text-xs font-medium text-tinta-2">
                      {t("colMontoEntregar")}
                    </Label>
                    <Input
                      id="pasaje-monto-entregar"
                      readOnly
                      tabIndex={-1}
                      value={formatearMonto(
                        seleccionada.monto_a_entregar.toFixed(2),
                        seleccionada.moneda,
                      )}
                      className="bg-muted/40 font-mono font-semibold tabular-nums text-tinta"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="pasaje-entregado" className="text-xs font-medium text-tinta-2">
                        {t("campoEntregado")}
                        <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
                      </Label>
                      {fondoActivo && (
                        <span className="font-mono text-xs text-tinta-3 tabular-nums">
                          {t("disponibleFondo")}:{" "}
                          {formatearMonto(disponibleFondoActivo.toFixed(2), fondoActivo.moneda)}
                        </span>
                      )}
                    </div>
                    <Input
                      id="pasaje-entregado"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0.00"
                      value={montoEntregado}
                      onChange={(e) => {
                        setMontoEntregado(e.target.value);
                        if (error) setError(null);
                      }}
                      className="font-mono tabular-nums"
                    />
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="flex items-center gap-2 rounded-control bg-tinta px-3 py-2 text-xs text-background"
                  >
                    <AlertCircle className="size-4 shrink-0" />
                    {error}
                  </p>
                )}

                <DialogFooter className="flex-wrap justify-between gap-2 border-t border-linea pt-4 sm:justify-between">
                  <Button
                    type="button"
                    variant="danger"
                    disabled={guardando}
                    onClick={manejarRechazarPasaje}
                  >
                    <XCircle className="size-4" />
                    {t("rechazar")}
                  </Button>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={guardando}
                      onClick={() => setSeleccionadaId(null)}
                    >
                      {t("cancelar")}
                    </Button>
                    <Button
                      type="submit"
                      disabled={!montoValido || guardando}
                      cargando={guardando}
                    >
                      {guardando ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      {t("entregar")}
                    </Button>
                  </div>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal de Desglose de Efectivo al presionar «Entregar» en una solicitud de pasaje */}
      {seleccionada && fondoActivo && (
        <ModalDesgloseEfectivo
          abierto={abiertoDesgloseEntrega}
          onOpenChange={(open) => {
            if (!guardando) {
              setAbiertoDesgloseEntrega(open);
              if (!open) setErrorDesgloseEntrega(null);
            }
          }}
          titulo={t("desgloseEntregaTitulo", { folio: String(seleccionada.folio) })}
          etiquetaObjetivo={t("campoEntregado")}
          etiquetaConfirmar={t("confirmarEntregaEfectivo")}
          moneda={fondoActivo.moneda}
          montoObjetivo={montoEntregadoNum}
          modo={fondoControlaStock ? "egreso" : "ingreso"}
          desgloseDisponible={fondoControlaStock ? fondoActivo.desglose : undefined}
          cantidades={cantidadesEntrega}
          onCambiarCantidad={(denom, cant) => {
            setCantidadesEntrega((prev) => ({ ...prev, [denom]: cant }));
            setErrorDesgloseEntrega(null);
          }}
          guardando={guardando}
          errorExterno={errorDesgloseEntrega}
          onConfirmar={confirmarEntregaConDesglose}
        />
      )}
    </>
  );
}
