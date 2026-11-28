"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, DollarSign, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { BotonAsiento } from "@/components/contabilidad/asiento/boton-asiento";
import { ModalDesgloseEfectivo } from "@/components/contabilidad/cajas/modal-desglose-efectivo";
import { AvisoError, AvisoOk, SELECT } from "@/components/contabilidad/comun";
import { Button } from "@/components/ui/button";
import { AccionesFormulario, FormularioGuiado, PasoFormulario } from "@/components/ui/formulario-guiado";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { redondear, type ConteoDenominacion } from "@/lib/contabilidad/cajas";
import { esFechaIso, formatearMonto, montoValido, tasaValida } from "@/lib/contabilidad/formato";
import type { DesgloseDenominacion } from "@/server/contabilidad/cajas/consultas";
import {
  asientoDePagoPrevio,
  obtenerDesgloseCajaParaPagoAction,
  pagarCxp,
  pagarCxpEfectivoAction,
  programarCxp,
  type EstadoCxpAccion,
} from "@/server/contabilidad/cxp/acciones";
import type { FilaCxp, OpcionCajaPago } from "@/server/contabilidad/cxp/consultas";
import type { Opcion, OpcionCategoria, OpcionCuenta } from "@/server/contabilidad/recibos/consultas";

const INICIAL: EstadoCxpAccion = { estado: "inicial" };

export function AccionesCxp({
  cxp,
  cuentasBancarias,
  cajasActivas,
  categorias,
  fondos,
  proyectos,
  hoy,
  puedeRegistrar,
  puedeAprobar,
}: {
  cxp: FilaCxp;
  cuentasBancarias: OpcionCuenta[];
  cajasActivas: OpcionCajaPago[];
  categorias: OpcionCategoria[];
  fondos: Opcion[];
  proyectos: Opcion[];
  hoy: string;
  puedeRegistrar: boolean;
  puedeAprobar: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("contab.cxp");
  const tc = useTranslations("contab");

  const [estadoProgramar, enviarProgramar, programando] = useActionState(programarCxp, INICIAL);
  const [estadoPagar, enviarPagar, pagando] = useActionState(pagarCxp, INICIAL);

  const cuentasMismaMoneda = useMemo(
    () => cuentasBancarias.filter((c) => c.moneda === cxp.moneda),
    [cuentasBancarias, cxp.moneda],
  );
  const cajasMismaMoneda = useMemo(
    () => cajasActivas.filter((c) => c.moneda === cxp.moneda),
    [cajasActivas, cxp.moneda],
  );

  const [fechaPago, setFechaPago] = useState(hoy);
  const [montoPago, setMontoPago] = useState(cxp.saldo);
  const [formaPago, setFormaPago] = useState<string>("transferencia");
  // «Asiento» usa lo que la persona lleva escrito en el pago, no valores fijos.
  const [cuentaPago, setCuentaPago] = useState(cxp.cuenta_salida_id ?? "");
  const [cajaPagoId, setCajaPagoId] = useState(() => cajasMismaMoneda[0]?.id ?? "");
  const [tasaPago, setTasaPago] = useState("");

  // Flujo de pago en efectivo integrado a Caja General con desglose de salida
  const [abiertoDesglose, setAbiertoDesglose] = useState(false);
  const [cantidadesDesglose, setCantidadesDesglose] = useState<Record<number, number>>({});
  const [desgloseModal, setDesgloseModal] = useState<DesgloseDenominacion[]>([]);
  const [saldosVivos, setSaldosVivos] = useState<Record<string, string>>({});
  const [cargandoDesglose, setCargandoDesglose] = useState(false);
  const [pagandoEfectivo, setPagandoEfectivo] = useState(false);
  const [errorEfectivo, setErrorEfectivo] = useState<string | null>(null);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [exitoEfectivo, setExitoEfectivo] = useState(false);

  const esEfectivo = formaPago === "efectivo";

  const cajaSeleccionada = useMemo(() => {
    const exacta = cajasMismaMoneda.find((c) => c.id === cajaPagoId);
    return exacta ?? cajasMismaMoneda[0] ?? null;
  }, [cajasMismaMoneda, cajaPagoId]);

  const saldoCajaActual = useMemo(() => {
    if (!cajaSeleccionada) return 0;
    const raw = saldosVivos[cajaSeleccionada.id] ?? cajaSeleccionada.saldoActual;
    return redondear(Number(raw) || 0);
  }, [cajaSeleccionada, saldosVivos]);

  const montoNumerico = useMemo(() => {
    const limpio = montoValido(montoPago.trim());
    return limpio ? redondear(Number(limpio)) : 0;
  }, [montoPago]);

  const superaEfectivoCaja =
    esEfectivo && cajaSeleccionada !== null && montoNumerico > 0 && montoNumerico > saldoCajaActual;

  const errorProgramar =
    estadoProgramar.estado !== "inicial" && estadoProgramar.estado !== "ok"
      ? tc(`error.${estadoProgramar.estado}` as never)
      : null;

  const errorPagarBanco =
    !esEfectivo && estadoPagar.estado !== "inicial" && estadoPagar.estado !== "ok"
      ? tc(`error.${estadoPagar.estado}` as never, { codigo: estadoPagar.codigo ?? "" } as never)
      : null;

  const errorVisible = esEfectivo
    ? errorEfectivo ?? (superaEfectivoCaja ? tc("error.saldo_caja_insuficiente") : null)
    : errorPagarBanco;

  const abierta = cxp.estado !== "pagada" && cxp.estado !== "anulada";

  function traducirEstadoError(res: EstadoCxpAccion): string {
    return tc(`error.${res.estado}` as never, { codigo: res.codigo ?? "" } as never);
  }

  async function manejarSubmitPago(e: React.FormEvent<HTMLFormElement>) {
    if (!esEfectivo) return;
    e.preventDefault();
    setErrorEfectivo(null);
    setErrorModal(null);
    setExitoEfectivo(false);

    if (!esFechaIso(fechaPago)) {
      setErrorEfectivo(tc("error.datos_invalidos"));
      return;
    }
    const montoLimpio = montoValido(montoPago.trim());
    if (!montoLimpio) {
      setErrorEfectivo(tc("error.monto_invalido"));
      return;
    }
    const montoNum = redondear(Number(montoLimpio));
    if (montoNum > redondear(Number(cxp.saldo))) {
      setErrorEfectivo(tc("error.supera_saldo"));
      return;
    }
    if (cxp.moneda === "USD" && !tasaValida(tasaPago.trim())) {
      setErrorEfectivo(tc("error.tasa_requerida"));
      return;
    }
    if (!cajaSeleccionada) {
      setErrorEfectivo(tc("error.caja_requerida"));
      return;
    }
    if (montoNum > saldoCajaActual) {
      setErrorEfectivo(tc("error.saldo_caja_insuficiente"));
      return;
    }

    setCargandoDesglose(true);
    try {
      const res = await obtenerDesgloseCajaParaPagoAction(cajaSeleccionada.id);
      if (!res.exito) {
        setErrorEfectivo(tc(`error.${res.error}` as never));
        return;
      }
      setSaldosVivos((prev) => ({ ...prev, [cajaSeleccionada.id]: res.saldoActual }));
      if (montoNum > redondear(Number(res.saldoActual))) {
        setErrorEfectivo(tc("error.saldo_caja_insuficiente"));
        return;
      }
      setDesgloseModal(res.desglose);
      setCantidadesDesglose({});
      setErrorModal(null);
      setAbiertoDesglose(true);
    } finally {
      setCargandoDesglose(false);
    }
  }

  async function confirmarPagoConDesglose(conteos: ConteoDenominacion[]) {
    if (!cajaSeleccionada) return;
    const montoLimpio = montoValido(montoPago.trim());
    if (!montoLimpio) {
      setErrorModal(tc("error.monto_invalido"));
      return;
    }

    setPagandoEfectivo(true);
    setErrorModal(null);
    try {
      const res = await pagarCxpEfectivoAction({
        id: cxp.id,
        cajaId: cajaSeleccionada.id,
        fecha: fechaPago,
        monto: montoLimpio,
        moneda: cxp.moneda,
        tasa: cxp.moneda === "USD" ? tasaPago.trim() : undefined,
        desglose: conteos.map((c) => ({
          denominacion: c.denominacion,
          cantidad: c.cantidad,
        })),
      });

      if (res.estado !== "ok") {
        setErrorModal(traducirEstadoError(res));
        if (
          res.estado === "denominacion_insuficiente" ||
          res.estado === "saldo_caja_insuficiente"
        ) {
          const actualizado = await obtenerDesgloseCajaParaPagoAction(cajaSeleccionada.id);
          if (actualizado.exito) {
            setDesgloseModal(actualizado.desglose);
            setSaldosVivos((prev) => ({ ...prev, [cajaSeleccionada.id]: actualizado.saldoActual }));
          }
        }
        return;
      }

      setAbiertoDesglose(false);
      setCantidadesDesglose({});
      setExitoEfectivo(true);
      router.refresh();
    } finally {
      setPagandoEfectivo(false);
    }
  }

  const ocupandoPago = pagando || cargandoDesglose || pagandoEfectivo;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Programar pago */}
      {abierta && puedeRegistrar && (
        <div className="rounded-tarjeta border border-linea bg-background p-6 space-y-4">
          <h3 className="font-semibold text-tinta flex items-center gap-2">
            <Calendar className="size-4 text-tinta-2" />
            {t("programar")}
          </h3>

          <form action={enviarProgramar} className="space-y-4">
            <input type="hidden" name="id" value={cxp.id} />

            <FormularioGuiado>
              <PasoFormulario titulo={t("pasos.programacion")}>
                <div className="space-y-1.5">
                  <Label htmlFor="fecha" className="text-sm font-medium">
                    {t("fechaProgramada")}
                  </Label>
                  <Input
                    id="fecha"
                    name="fecha"
                    type="date"
                    required
                    defaultValue={cxp.fecha_programada ?? hoy}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cuenta" className="text-sm font-medium">
                    {t("cuentaSalida")} ({cxp.moneda})
                  </Label>
                  <select
                    id="cuenta"
                    name="cuenta"
                    className={SELECT}
                    required
                    defaultValue={cxp.cuenta_salida_id ?? cuentasMismaMoneda[0]?.id ?? ""}
                  >
                    {cuentasMismaMoneda.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} ({c.moneda})
                      </option>
                    ))}
                  </select>
                </div>
              </PasoFormulario>

              <PasoFormulario titulo={t("pasos.clasificacion")}>
                <div className="space-y-1.5">
                  <Label htmlFor="categoria" className="text-sm font-medium">
                    {t("categoria")}
                  </Label>
                  <select
                    id="categoria"
                    name="categoria"
                    className={SELECT}
                    required={cxp.origen !== "factura"}
                    defaultValue={cxp.categoria_id ?? ""}
                  >
                    {cxp.origen === "factura" && (
                      <option value="">{t("ninguno")}</option>
                    )}
                    {categorias
                      .filter((c) => c.tipo !== "ingreso")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="fondo" className="text-sm font-medium">
                    {t("fondo")}
                  </Label>
                  <select
                    id="fondo"
                    name="fondo"
                    className={SELECT}
                    required
                    defaultValue={cxp.fondo_id}
                  >
                    {fondos.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="proyecto" className="text-sm font-medium">
                    {t("proyecto")}
                  </Label>
                  <select
                    id="proyecto"
                    name="proyecto"
                    className={SELECT}
                    defaultValue={cxp.proyecto_id ?? ""}
                  >
                    <option value="">{t("ninguno")}</option>
                    {proyectos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </PasoFormulario>

              {errorProgramar && <AvisoError>{errorProgramar}</AvisoError>}
              {estadoProgramar.estado === "ok" && <AvisoOk>{t("ok")}</AvisoOk>}

              <AccionesFormulario>
                <Button type="submit" variant="secondary" disabled={programando} className="w-full">
                  {programando ? <Loader2 className="size-4 animate-spin" /> : <Calendar className="size-4" />}
                  {t("guardarProgramacion")}
                </Button>
              </AccionesFormulario>
            </FormularioGuiado>
          </form>
        </div>
      )}

      {/* Registrar pago */}
      {abierta && puedeAprobar && (
        <div className="rounded-tarjeta border border-linea bg-background p-6 space-y-4">
          <h3 className="font-semibold text-tinta flex items-center gap-2">
            <DollarSign className="size-4 text-tinta-2" />
            {t("pagar")}
          </h3>

          <form action={enviarPagar} onSubmit={manejarSubmitPago} className="space-y-4">
            <input type="hidden" name="id" value={cxp.id} />
            <input type="hidden" name="moneda" value={cxp.moneda} />

            <FormularioGuiado>
              <PasoFormulario titulo={t("pasos.monto")}>
                {!esEfectivo && (
                  <div className="space-y-1.5">
                    <Label htmlFor="cuenta_pago" className="text-sm font-medium">
                      {t("cuentaSalida")} ({cxp.moneda})
                    </Label>
                    <select
                      id="cuenta_pago"
                      name="cuenta"
                      className={SELECT}
                      required
                      value={cuentaPago || (cuentasMismaMoneda[0]?.id ?? "")}
                      onChange={(e) => setCuentaPago(e.target.value)}
                    >
                      {cuentasMismaMoneda.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre} ({c.moneda})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="fecha_pago" className="text-sm font-medium">
                      {t("fechaPago")}
                    </Label>
                    <Input
                      id="fecha_pago"
                      name="fecha"
                      type="date"
                      required
                      value={fechaPago}
                      onChange={(e) => {
                        setFechaPago(e.target.value);
                        setErrorEfectivo(null);
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="monto_pago" className="text-sm font-medium">
                      {t("montoPago")} ({cxp.moneda})
                    </Label>
                    <Input
                      id="monto_pago"
                      name="monto"
                      inputMode="decimal"
                      required
                      value={montoPago}
                      onChange={(e) => {
                        setMontoPago(e.target.value);
                        setErrorEfectivo(null);
                      }}
                    />
                  </div>
                </div>
              </PasoFormulario>

              <PasoFormulario titulo={t("pasos.medio")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="forma_pago" className="text-sm font-medium">
                      {t("formaPago")}
                    </Label>
                    <select
                      id="forma_pago"
                      name="forma_pago"
                      className={SELECT}
                      value={formaPago}
                      onChange={(e) => {
                        setFormaPago(e.target.value);
                        setErrorEfectivo(null);
                        setExitoEfectivo(false);
                      }}
                      required
                    >
                      <option value="transferencia">{tc("formaPago.transferencia")}</option>
                      <option value="cheque">{tc("formaPago.cheque")}</option>
                      <option value="efectivo">{tc("formaPago.efectivo")}</option>
                      <option value="tarjeta">{tc("formaPago.tarjeta")}</option>
                    </select>
                  </div>

                  {esEfectivo ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="caja_pago" className="text-sm font-medium">
                        {t("caja")}
                      </Label>
                      <select
                        id="caja_pago"
                        name="caja_id"
                        className={SELECT}
                        required
                        disabled={cajasMismaMoneda.length === 0}
                        value={cajaSeleccionada?.id ?? ""}
                        onChange={(e) => {
                          setCajaPagoId(e.target.value);
                          setErrorEfectivo(null);
                        }}
                      >
                        {cajasMismaMoneda.length === 0 ? (
                          <option value="">{t("sinCajasActivas", { moneda: cxp.moneda })}</option>
                        ) : (
                          cajasMismaMoneda.map((c) => {
                            const saldoTexto = saldosVivos[c.id] ?? c.saldoActual;
                            return (
                              <option key={c.id} value={c.id}>
                                {c.nombre} · {formatearMonto(saldoTexto, c.moneda)}
                              </option>
                            );
                          })
                        )}
                      </select>
                      {cajaSeleccionada && (
                        <p className="text-xs text-tinta-2 tabular-nums">
                          {t("disponibleEnCaja", {
                            monto: formatearMonto(saldoCajaActual.toFixed(2), cxp.moneda),
                          })}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="referencia" className="text-sm font-medium">
                        {t("referencia")}
                      </Label>
                      <Input
                        id="referencia"
                        name="referencia"
                        maxLength={120}
                      />
                    </div>
                  )}
                </div>

                {cxp.moneda === "USD" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="tasa" className="text-sm font-medium">
                      {t("tasa")}
                    </Label>
                    <Input
                      id="tasa"
                      name="tasa"
                      inputMode="decimal"
                      required
                      placeholder="60.0000"
                      value={tasaPago}
                      onChange={(e) => {
                        setTasaPago(e.target.value);
                        setErrorEfectivo(null);
                      }}
                    />
                  </div>
                )}
              </PasoFormulario>

              {errorVisible && <AvisoError>{errorVisible}</AvisoError>}
              {(estadoPagar.estado === "ok" || exitoEfectivo) && <AvisoOk>{t("ok")}</AvisoOk>}

              <AccionesFormulario>
                <BotonAsiento
                  size="default"
                  className="w-full sm:w-auto"
                  cargar={() =>
                    asientoDePagoPrevio(
                      cxp.id,
                      esEfectivo
                        ? (cajaSeleccionada?.id ?? "")
                        : (cuentaPago || (cuentasMismaMoneda[0]?.id ?? "")),
                      montoPago,
                      tasaPago,
                      formaPago,
                    )
                  }
                />
                <Button
                  type="submit"
                  disabled={
                    ocupandoPago ||
                    (esEfectivo && (cajasMismaMoneda.length === 0 || superaEfectivoCaja))
                  }
                  className="w-full"
                >
                  {ocupandoPago ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  {t("confirmarPago")}
                </Button>
              </AccionesFormulario>
            </FormularioGuiado>
          </form>
        </div>
      )}

      {/* Modal de desglose de salida de efectivo al pagar factura desde Caja General */}
      {cajaSeleccionada && (
        <ModalDesgloseEfectivo
          abierto={abiertoDesglose}
          onOpenChange={(open) => {
            if (!pagandoEfectivo) {
              setAbiertoDesglose(open);
              if (!open) setErrorModal(null);
            }
          }}
          titulo={t("tituloDesglosePago", { caja: cajaSeleccionada.nombre })}
          etiquetaObjetivo={t("montoAPagar")}
          etiquetaConfirmar={t("confirmarPagoEfectivo")}
          moneda={cxp.moneda}
          montoObjetivo={montoNumerico}
          modo="egreso"
          desgloseDisponible={desgloseModal}
          cantidades={cantidadesDesglose}
          onCambiarCantidad={(denom, cant) => {
            setCantidadesDesglose((prev) => ({ ...prev, [denom]: cant }));
            setErrorModal(null);
          }}
          guardando={pagandoEfectivo}
          errorExterno={errorModal}
          onConfirmar={confirmarPagoConDesglose}
        />
      )}
    </div>
  );
}
