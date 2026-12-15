"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Eye, Lock, Loader2, PlusCircle, Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { ModalDesgloseEfectivo } from "@/components/contabilidad/cajas/modal-desglose-efectivo";
import { AvisoError, SELECT } from "@/components/contabilidad/comun";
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
import { useRouter } from "@/i18n/navigation";
import { redondear, type ConteoDenominacion } from "@/lib/contabilidad/cajas";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import {
  cerrarFondoPasajeAction,
  solicitarFondoPasajeAction,
} from "@/server/contabilidad/pasaje/acciones";
import type {
  FondoPasajeResumen,
  OpcionBancoFondo,
  OpcionCajaFondo,
} from "@/server/contabilidad/pasaje/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Tres botones superiores del módulo de Pasaje (Etapa #3):
 *   1. «Solicitar fondo» (Monto solicitado + Origen Caja/Banco)
 *   2. «Ver fondos» (Fecha DD/MM/YYYY, Solicitado por, Origen, Monto, Utilizado, Estado)
 *   3. «Cierre de fondo» (botón rojo: valida pasajes pendientes, pide confirmación Sí/No,
 *      abre desglose de efectivo sobrante hacia Caja y genera asiento de cierre).
 */
export function ControlesFondosPasaje({
  fondos,
  fondoActivo,
  cajasDisponibles,
  bancosDisponibles,
  pendientesCount,
  puedeRegistrar,
}: {
  fondos: readonly FondoPasajeResumen[];
  fondoActivo: FondoPasajeResumen | null;
  cajasDisponibles: readonly OpcionCajaFondo[];
  bancosDisponibles: readonly OpcionBancoFondo[];
  pendientesCount: number;
  puedeRegistrar: boolean;
}) {
  const t = useTranslations("contab.pasaje");
  const router = useRouter();
  const avisar = useToast();

  // ── 1) Modal Solicitar fondo ──
  const [abiertoSolicitar, setAbiertoSolicitar] = useState(false);
  const [montoSolicitado, setMontoSolicitado] = useState("");
  const [origen, setOrigen] = useState<"caja" | "banco">("caja");
  const [cajaId, setCajaId] = useState(() => cajasDisponibles[0]?.id ?? "");
  const [bancoId, setBancoId] = useState(() => bancosDisponibles[0]?.id ?? "");
  const [errorSolicitar, setErrorSolicitar] = useState<string | null>(null);
  const [guardandoSolicitar, setGuardandoSolicitar] = useState(false);

  // ── 2) Modal Ver fondos ──
  const [abiertoVer, setAbiertoVer] = useState(false);

  // ── 3) Flujo Cierre de fondo ──
  const [abiertoBloqueoPendientes, setAbiertoBloqueoPendientes] = useState(false);
  const [abiertoConfirmarCierre, setAbiertoConfirmarCierre] = useState(false);
  const [cajaDestinoCierreId, setCajaDestinoCierreId] = useState("");
  const [abiertoDesgloseCierre, setAbiertoDesgloseCierre] = useState(false);
  const [cantidadesCierre, setCantidadesCierre] = useState<Record<number, number>>({});
  const [errorCierre, setErrorCierre] = useState<string | null>(null);
  const [cerrando, setCerrando] = useState(false);

  const montoFondoActivo = fondoActivo ? redondear(Number(fondoActivo.monto) || 0) : 0;
  const utilizadoFondoActivo = fondoActivo ? redondear(Number(fondoActivo.utilizado) || 0) : 0;
  const sobranteFondoActivo = redondear(Math.max(0, montoFondoActivo - utilizadoFondoActivo));

  const cajasMismaMonedaFondo = useMemo(() => {
    if (!fondoActivo) return [];
    return cajasDisponibles.filter((c) => c.moneda === fondoActivo.moneda);
  }, [cajasDisponibles, fondoActivo]);

  function abrirModalSolicitar() {
    setMontoSolicitado("");
    setOrigen("caja");
    setCajaId(cajasDisponibles[0]?.id ?? "");
    setBancoId(bancosDisponibles[0]?.id ?? "");
    setErrorSolicitar(null);
    setAbiertoSolicitar(true);
  }

  async function manejarEnviarSolicitudFondo(e: React.FormEvent) {
    e.preventDefault();
    setErrorSolicitar(null);
    const num = redondear(Number(montoSolicitado) || 0);
    if (!(num > 0)) {
      setErrorSolicitar(t("errores.datos_invalidos"));
      return;
    }
    const targetCaja = cajaId || cajasDisponibles[0]?.id || "";
    const targetBanco = bancoId || bancosDisponibles[0]?.id || "";
    if (origen === "caja" && !targetCaja) {
      setErrorSolicitar(t("errores.caja_no_valida"));
      return;
    }
    if (origen === "banco" && !targetBanco) {
      setErrorSolicitar(t("errores.banco_no_valido"));
      return;
    }

    setGuardandoSolicitar(true);
    try {
      const res = await solicitarFondoPasajeAction({
        monto: num,
        origen,
        cajaId: origen === "caja" ? targetCaja : null,
        cuentaBancariaId: origen === "banco" ? targetBanco : null,
      });
      if (!res.ok) {
        setErrorSolicitar(t(`errores.${res.error}` as never));
        return;
      }
      setAbiertoSolicitar(false);
      avisar({ titulo: t("fondoSolicitadoOk") });
      router.refresh();
    } finally {
      setGuardandoSolicitar(false);
    }
  }

  function manejarClickCierreFondo() {
    setErrorCierre(null);
    if (!fondoActivo) return;
    if (pendientesCount > 0) {
      setAbiertoBloqueoPendientes(true);
      return;
    }
    const defaultCaja =
      (fondoActivo.cajaId &&
      cajasMismaMonedaFondo.some((c) => c.id === fondoActivo.cajaId)
        ? fondoActivo.cajaId
        : cajasMismaMonedaFondo[0]?.id) ?? "";
    setCajaDestinoCierreId(defaultCaja);
    setAbiertoConfirmarCierre(true);
  }

  async function manejarConfirmarSiCierre() {
    if (!fondoActivo) return;
    setErrorCierre(null);

    // Si hay sobrante > 0, abrir desglose de efectivo para devolver a Caja
    if (sobranteFondoActivo > 0.005) {
      if (!cajaDestinoCierreId) {
        setErrorCierre(t("errores.caja_no_valida"));
        return;
      }
      // Pre-cargar cantidades remanentes del fondo si existen y coinciden con el sobrante
      const iniciales: Record<number, number> = {};
      for (const d of fondoActivo.desglose) {
        if (d.cantidad > 0) iniciales[d.denominacion] = d.cantidad;
      }
      setCantidadesCierre(iniciales);
      setAbiertoConfirmarCierre(false);
      setAbiertoDesgloseCierre(true);
      return;
    }

    // Si el fondo se consumió 100% (sobrante = 0), cerrar directamente generando el asiento
    setCerrando(true);
    try {
      const res = await cerrarFondoPasajeAction({ fondoId: fondoActivo.id });
      if (!res.ok) {
        setErrorCierre(t(`errores.${res.error}` as never));
        return;
      }
      setAbiertoConfirmarCierre(false);
      avisar({ titulo: t("fondoCerradoOk") });
      router.refresh();
    } finally {
      setCerrando(false);
    }
  }

  async function confirmarCierreConDesglose(conteos: ConteoDenominacion[]) {
    if (!fondoActivo) return;
    setCerrando(true);
    setErrorCierre(null);
    try {
      const res = await cerrarFondoPasajeAction({
        fondoId: fondoActivo.id,
        cajaDestinoId: cajaDestinoCierreId,
        desglose: conteos.map((c) => ({
          denominacion: c.denominacion,
          cantidad: c.cantidad,
        })),
      });
      if (!res.ok) {
        setErrorCierre(t(`errores.${res.error}` as never));
        return;
      }
      setAbiertoDesgloseCierre(false);
      setCantidadesCierre({});
      avisar({ titulo: t("fondoCerradoOk") });
      router.refresh();
    } finally {
      setCerrando(false);
    }
  }

  const cajaDestinoNombre =
    cajasMismaMonedaFondo.find((c) => c.id === cajaDestinoCierreId)?.nombre ??
    fondoActivo?.cajaNombre ??
    t("origenCaja");

  return (
    <>
      {/* 3 botones principales en la parte superior del módulo de Pasaje */}
      <div className="flex flex-wrap items-center gap-2.5">
        {puedeRegistrar && (
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={fondoActivo !== null}
            title={fondoActivo ? t("errores.ya_existe_fondo_activo") : undefined}
            onClick={abrirModalSolicitar}
          >
            <PlusCircle className="size-4" />
            {t("solicitarFondo")}
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => setAbiertoVer(true)}
        >
          <Eye className="size-4" />
          {t("verFondos")}
        </Button>

        {puedeRegistrar && (
          <Button
            type="button"
            variant="danger-solid"
            size="md"
            disabled={!fondoActivo}
            title={!fondoActivo ? t("errores.sin_fondo_activo") : undefined}
            onClick={manejarClickCierreFondo}
          >
            <Lock className="size-4" />
            {t("cierreFondo")}
          </Button>
        )}
      </div>

      {/* Modal 1: Solicitar fondo */}
      <Dialog
        open={abiertoSolicitar}
        onOpenChange={(open) => {
          if (!guardandoSolicitar) setAbiertoSolicitar(open);
        }}
      >
        <DialogContent className="md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("solicitarFondoTitulo")}</DialogTitle>
            <DialogDescription>{t("solicitarFondoDesc")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={manejarEnviarSolicitudFondo} className="space-y-4 pt-1 text-sm">
            <div className="space-y-1.5">
              <Label htmlFor="fp-monto" className="text-xs font-medium text-tinta-2">
                {t("montoSolicitado")}
                <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
              </Label>
              <Input
                id="fp-monto"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={montoSolicitado}
                onChange={(e) => {
                  setMontoSolicitado(e.target.value);
                  setErrorSolicitar(null);
                }}
                className="font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fp-origen" className="text-xs font-medium text-tinta-2">
                {t("origenFondo")}
                <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
              </Label>
              <select
                id="fp-origen"
                required
                value={origen}
                onChange={(e) => {
                  setOrigen(e.target.value === "banco" ? "banco" : "caja");
                  setErrorSolicitar(null);
                }}
                className={cn(SELECT, "h-9 px-3 text-sm")}
              >
                <option value="caja">{t("origenCaja")}</option>
                <option value="banco">{t("origenBanco")}</option>
              </select>
            </div>

            {origen === "caja" ? (
              <div className="space-y-1.5">
                <Label htmlFor="fp-caja" className="text-xs font-medium text-tinta-2">
                  {t("seleccionarCaja")}
                  <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
                </Label>
                <select
                  id="fp-caja"
                  required
                  disabled={cajasDisponibles.length === 0}
                  value={cajaId}
                  onChange={(e) => {
                    setCajaId(e.target.value);
                    setErrorSolicitar(null);
                  }}
                  className={cn(SELECT, "h-9 px-3 text-sm")}
                >
                  {cajasDisponibles.length === 0 ? (
                    <option value="">{t("sinCajasDisponibles")}</option>
                  ) : (
                    cajasDisponibles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} · {formatearMonto(Number(c.saldoActual).toFixed(2), c.moneda)}
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="fp-banco" className="text-xs font-medium text-tinta-2">
                  {t("seleccionarBanco")}
                  <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
                </Label>
                <select
                  id="fp-banco"
                  required
                  disabled={bancosDisponibles.length === 0}
                  value={bancoId}
                  onChange={(e) => {
                    setBancoId(e.target.value);
                    setErrorSolicitar(null);
                  }}
                  className={cn(SELECT, "h-9 px-3 text-sm")}
                >
                  {bancosDisponibles.length === 0 ? (
                    <option value="">{t("sinBancosDisponibles")}</option>
                  ) : (
                    bancosDisponibles.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.banco} · {b.nombre} ({b.moneda})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {errorSolicitar && <AvisoError>{errorSolicitar}</AvisoError>}

            <DialogFooter className="gap-2 border-t border-linea pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={guardandoSolicitar}
                onClick={() => setAbiertoSolicitar(false)}
              >
                {t("cancelar")}
              </Button>
              <Button
                type="submit"
                disabled={
                  guardandoSolicitar ||
                  (origen === "caja" && cajasDisponibles.length === 0) ||
                  (origen === "banco" && bancosDisponibles.length === 0)
                }
                cargando={guardandoSolicitar}
              >
                {guardandoSolicitar ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {t("guardarSolicitudFondo")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 2: Ver fondos (6 columnas: Fecha, Solicitado por, Origen, Monto, Utilizado, Estado) */}
      <Dialog open={abiertoVer} onOpenChange={setAbiertoVer}>
        <DialogContent className="flex max-h-[88vh] w-[96vw] flex-col overflow-hidden md:max-w-5xl">
          <DialogHeader className="shrink-0">
            <DialogTitle>{t("verFondosTitulo")}</DialogTitle>
            <DialogDescription>{t("verFondosDesc")}</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-auto pt-1">
            <div className="overflow-x-auto rounded-control border border-linea">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-linea text-xs uppercase tracking-wider text-tinta-2">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-2.5 font-medium">{t("colFecha")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("colSolicitadoPor")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("colOrigen")}</th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right font-medium">
                      {t("colMonto")}
                    </th>
                    <th className="whitespace-nowrap px-4 py-2.5 text-right font-medium">
                      {t("colUtilizado")}
                    </th>
                    <th className="whitespace-nowrap px-4 py-2.5 font-medium">{t("colEstado")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  <Paginado>{fondos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs text-tinta-3">
                        {t("sinFondos")}
                      </td>
                    </tr>
                  ) : (
                    fondos.map((f) => {
                      const detalleOrigen =
                        f.origen === "caja" ? f.cajaNombre : f.bancoNombre;
                      return (
                        <tr key={f.id} className="hover:bg-muted/30">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-tinta-2">
                            {fechaDdMmYyyy(f.fecha)}
                          </td>
                          <td className="px-4 py-3 font-medium text-tinta">
                            {f.solicitadoPorNombre}
                          </td>
                          <td className="px-4 py-3 text-tinta">
                            <span className="block font-medium">
                              {f.origen === "caja" ? t("origenCaja") : t("origenBanco")}
                            </span>
                            {detalleOrigen && (
                              <span className="block text-xs text-tinta-2">{detalleOrigen}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-tinta">
                            {formatearMonto(Number(f.monto).toFixed(2), f.moneda)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-marca-700">
                            {formatearMonto(Number(f.utilizado).toFixed(2), f.moneda)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <StatusBadge status={f.estado} />
                          </td>
                        </tr>
                      );
                    })
                  )}</Paginado>
                </tbody>
              </table>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal 3A: Bloqueo si existen solicitudes de pasaje pendientes */}
      <Dialog open={abiertoBloqueoPendientes} onOpenChange={setAbiertoBloqueoPendientes}>
        <DialogContent className="md:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-status-danger-fg">
              <AlertTriangle className="size-5 shrink-0" />
              {t("cierreBloqueadoTitulo")}
            </DialogTitle>
            <DialogDescription>
              {t("cierreBloqueadoDesc", { cantidad: String(pendientesCount) })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="border-t border-linea pt-4">
            <Button type="button" onClick={() => setAbiertoBloqueoPendientes(false)}>
              {t("entendido")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal 3B: Confirmación de Cierre de fondo (Sí / No) */}
      <Dialog
        open={abiertoConfirmarCierre}
        onOpenChange={(open) => {
          if (!cerrando) setAbiertoConfirmarCierre(open);
        }}
      >
        <DialogContent className="md:max-w-lg">
          {fondoActivo && (
            <>
              <DialogHeader>
                <DialogTitle>{t("confirmarCierreTitulo")}</DialogTitle>
                <DialogDescription>{t("confirmarCierrePregunta")}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4 pt-1 text-sm">
                <div className="grid grid-cols-1 gap-3 rounded-control border border-linea bg-muted/25 p-4 sm:grid-cols-3">
                  <div>
                    <span className="texto-meta block">{t("colMonto")}</span>
                    <span className="font-mono font-semibold tabular-nums text-tinta">
                      {formatearMonto(montoFondoActivo.toFixed(2), fondoActivo.moneda)}
                    </span>
                  </div>
                  <div>
                    <span className="texto-meta block">{t("colUtilizado")}</span>
                    <span className="font-mono font-semibold tabular-nums text-marca-700">
                      {formatearMonto(utilizadoFondoActivo.toFixed(2), fondoActivo.moneda)}
                    </span>
                  </div>
                  <div>
                    <span className="texto-meta block">{t("sobranteReintegrar")}</span>
                    <span className="font-mono font-semibold tabular-nums text-status-success-fg">
                      {formatearMonto(sobranteFondoActivo.toFixed(2), fondoActivo.moneda)}
                    </span>
                  </div>
                </div>

                {sobranteFondoActivo > 0.005 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="fp-caja-cierre" className="text-xs font-medium text-tinta-2">
                      {t("cajaReintegro")}
                      <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
                    </Label>
                    <select
                      id="fp-caja-cierre"
                      required
                      disabled={cajasMismaMonedaFondo.length === 0}
                      value={cajaDestinoCierreId}
                      onChange={(e) => {
                        setCajaDestinoCierreId(e.target.value);
                        setErrorCierre(null);
                      }}
                      className={cn(SELECT, "h-9 px-3 text-sm")}
                    >
                      {cajasMismaMonedaFondo.length === 0 ? (
                        <option value="">{t("sinCajasDisponibles")}</option>
                      ) : (
                        cajasMismaMonedaFondo.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre} ({c.moneda})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}

                {errorCierre && <AvisoError>{errorCierre}</AvisoError>}
              </div>

              <DialogFooter className="gap-2 border-t border-linea pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={cerrando}
                  onClick={() => setAbiertoConfirmarCierre(false)}
                >
                  {t("no")}
                </Button>
                <Button
                  type="button"
                  variant="danger-solid"
                  disabled={
                    cerrando ||
                    (sobranteFondoActivo > 0.005 && cajasMismaMonedaFondo.length === 0)
                  }
                  cargando={cerrando}
                  onClick={manejarConfirmarSiCierre}
                >
                  {cerrando && <Loader2 className="size-4 animate-spin" />}
                  {t("si")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal 3C: Desglose de efectivo sobrante hacia Caja al cerrar el fondo */}
      {fondoActivo && sobranteFondoActivo > 0.005 && (
        <ModalDesgloseEfectivo
          abierto={abiertoDesgloseCierre}
          onOpenChange={(open) => {
            if (!cerrando) {
              setAbiertoDesgloseCierre(open);
              if (!open) setErrorCierre(null);
            }
          }}
          titulo={t("desgloseCierreTitulo", { caja: cajaDestinoNombre })}
          etiquetaObjetivo={t("sobranteReintegrar")}
          etiquetaConfirmar={t("confirmarCierreFondo")}
          moneda={fondoActivo.moneda}
          montoObjetivo={sobranteFondoActivo}
          modo="ingreso"
          cantidades={cantidadesCierre}
          onCambiarCantidad={(denom, cant) => {
            setCantidadesCierre((prev) => ({ ...prev, [denom]: cant }));
            setErrorCierre(null);
          }}
          guardando={cerrando}
          errorExterno={errorCierre}
          onConfirmar={confirmarCierreConDesglose}
        />
      )}
    </>
  );
}
