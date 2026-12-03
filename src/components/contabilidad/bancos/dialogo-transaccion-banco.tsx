"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDownLeft, ArrowUpRight, Check, Loader2 } from "lucide-react";

import { BotonAsiento } from "@/components/contabilidad/asiento/boton-asiento";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  previsualizarAsientoTransaccionBancoAction,
  registrarTransaccionBancoAction,
  type CuentaContrapartidaBanco,
  type ImpuestoTransferenciaConfig,
  type TipoTransaccionBanco,
} from "@/server/contabilidad/bancos/transacciones";

/**
 * Botones y modales de Ingreso / Egreso bancario contra cuentas contables:
 *   - Mismas cuentas habilitadas que Caja General (`agregar_a_caja_ingreso` / `agregar_a_caja_egreso`)
 *   - Sin desglose de efectivo
 *   - Referencia (opcional), Comisión (opcional), Contiene impuesto (activo por defecto)
 *   - Botón «Asiento» para previsualizar el asiento contable antes de guardar
 */
export function AccionesTransaccionBanco({
  cuentaBancoId,
  nombreBanco,
  moneda,
  hoyIso,
  cuentasIngreso,
  cuentasEgreso,
  impuestoTransferencia,
}: {
  cuentaBancoId: string;
  nombreBanco: string;
  moneda: "DOP" | "USD";
  hoyIso: string;
  cuentasIngreso: CuentaContrapartidaBanco[];
  cuentasEgreso: CuentaContrapartidaBanco[];
  impuestoTransferencia: ImpuestoTransferenciaConfig | null;
}) {
  return (
    <>
      <DialogoTransaccionBanco
        tipo="ingreso"
        cuentaBancoId={cuentaBancoId}
        nombreBanco={nombreBanco}
        moneda={moneda}
        hoyIso={hoyIso}
        cuentas={cuentasIngreso}
        impuestoTransferencia={impuestoTransferencia}
      />
      <DialogoTransaccionBanco
        tipo="egreso"
        cuentaBancoId={cuentaBancoId}
        nombreBanco={nombreBanco}
        moneda={moneda}
        hoyIso={hoyIso}
        cuentas={cuentasEgreso}
        impuestoTransferencia={impuestoTransferencia}
      />
    </>
  );
}

function DialogoTransaccionBanco({
  tipo,
  cuentaBancoId,
  nombreBanco,
  moneda,
  hoyIso,
  cuentas,
  impuestoTransferencia,
}: {
  tipo: TipoTransaccionBanco;
  cuentaBancoId: string;
  nombreBanco: string;
  moneda: "DOP" | "USD";
  hoyIso: string;
  cuentas: CuentaContrapartidaBanco[];
  impuestoTransferencia: ImpuestoTransferenciaConfig | null;
}) {
  const t = useTranslations("contab.bancos.transaccion");
  const router = useRouter();
  const [enCurso, iniciar] = useTransition();

  const [abierto, setAbierto] = useState(false);
  const [cuentaContrapartidaId, setCuentaContrapartidaId] = useState("");
  const [fecha, setFecha] = useState(hoyIso);
  const [monto, setMonto] = useState("");
  const [referencia, setReferencia] = useState("");
  const [concepto, setConcepto] = useState("");
  const [comision, setComision] = useState("");
  // Predeterminado habilitado según requerimiento
  const [contieneImpuesto, setContieneImpuesto] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const montoNum = useMemo(() => Number(monto.replace(/,/g, "")) || 0, [monto]);
  const comisionNum = useMemo(() => Math.max(0, Number(comision.replace(/,/g, "")) || 0), [comision]);

  const impuestoEstimado = useMemo(() => {
    if (!contieneImpuesto || !impuestoTransferencia || !(montoNum > 0)) return 0;
    if (impuestoTransferencia.formatoValor === "monto_fijo") {
      return Math.round(impuestoTransferencia.valor * 100) / 100;
    }
    return Math.round(((montoNum * impuestoTransferencia.valor) / 100) * 100) / 100;
  }, [contieneImpuesto, impuestoTransferencia, montoNum]);

  const abrirCambio = (next: boolean) => {
    setAbierto(next);
    if (next) {
      setError(null);
      setFecha(hoyIso);
      setCuentaContrapartidaId("");
      setMonto("");
      setReferencia("");
      setConcepto("");
      setComision("");
      setContieneImpuesto(true);
    }
  };

  const construirInput = () => ({
    cuentaBancoId,
    tipo,
    cuentaContrapartidaId,
    concepto,
    referencia,
    monto: montoNum,
    comision: comisionNum,
    contieneImpuesto,
    fecha,
  });

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!cuentaContrapartidaId) {
      setError(t("errorCuenta"));
      return;
    }
    if (!(montoNum > 0)) {
      setError(t("errorMonto"));
      return;
    }
    if (concepto.trim().length < 2) {
      setError(t("errorConcepto"));
      return;
    }

    iniciar(async () => {
      const res = await registrarTransaccionBancoAction(construirInput());
      if (!res.ok) {
        setError(t(`errores.${res.error}` as "errores.error"));
        return;
      }
      setAbierto(false);
      router.refresh();
    });
  };

  const simbolo = moneda === "USD" ? "US$" : "RD$";

  return (
    <Dialog open={abierto} onOpenChange={abrirCambio}>
      <DialogTrigger asChild>
        <Button type="button" variant={tipo === "ingreso" ? "default" : "outline"} size="sm">
          {tipo === "ingreso" ? (
            <ArrowDownLeft className="size-4" />
          ) : (
            <ArrowUpRight className="size-4" />
          )}
          {tipo === "ingreso" ? t("botonIngreso") : t("botonEgreso")}
        </Button>
      </DialogTrigger>

      <DialogContent className="md:max-w-xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={guardar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {tipo === "ingreso"
                ? t("tituloIngreso", { banco: nombreBanco })
                : t("tituloEgreso", { banco: nombreBanco })}
            </DialogTitle>
            <DialogDescription>
              {tipo === "ingreso" ? t("descIngreso") : t("descEgreso")}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg"
            >
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`ban-cta-${tipo}`} className="block leading-snug">
              {tipo === "ingreso" ? t("tipoIngreso") : t("tipoEgreso")} *
            </Label>
            <Select value={cuentaContrapartidaId} onValueChange={setCuentaContrapartidaId}>
              <SelectTrigger id={`ban-cta-${tipo}`} className="w-full">
                <SelectValue placeholder={t("seleccionarCuenta")} />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {cuentas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.codigo} · {c.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {cuentas.length === 0 && (
              <p className="text-xs text-tinta-2">{t("sinCuentasHabilitadas")}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
            <div className="space-y-1.5">
              <Label htmlFor={`ban-fecha-${tipo}`} className="block leading-snug">
                {t("fecha")} *
              </Label>
              <Input
                id={`ban-fecha-${tipo}`}
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`ban-monto-${tipo}`} className="block leading-snug">
                {t("monto")} ({moneda}) *
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-medium text-tinta-3">
                  {simbolo}
                </span>
                <Input
                  id={`ban-monto-${tipo}`}
                  type="text"
                  inputMode="decimal"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value.replace(/[^0-9.,]/g, ""))}
                  placeholder="0.00"
                  className="pl-11 text-right font-mono tabular-nums"
                  required
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
            <div className="space-y-1.5">
              <Label htmlFor={`ban-ref-${tipo}`} className="block leading-snug">
                {t("referencia")}
              </Label>
              <Input
                id={`ban-ref-${tipo}`}
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder={t("referenciaPlaceholder")}
                maxLength={120}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`ban-comision-${tipo}`} className="block leading-snug">
                {t("comision")} ({moneda})
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-medium text-tinta-3">
                  {simbolo}
                </span>
                <Input
                  id={`ban-comision-${tipo}`}
                  type="text"
                  inputMode="decimal"
                  value={comision}
                  onChange={(e) => setComision(e.target.value.replace(/[^0-9.,]/g, ""))}
                  placeholder="0.00"
                  className="pl-11 text-right font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`ban-concepto-${tipo}`} className="block leading-snug">
              {t("concepto")} *
            </Label>
            <Input
              id={`ban-concepto-${tipo}`}
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder={t("conceptoPlaceholder")}
              maxLength={200}
              required
            />
          </div>

          {/* Check: Contiene impuesto (habilitado por defecto) */}
          <div className="rounded-lg border border-linea bg-surface-2/60 p-3 space-y-1">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="flex items-center gap-2.5 text-sm font-medium text-tinta">
                <input
                  type="checkbox"
                  checked={contieneImpuesto}
                  onChange={(e) => setContieneImpuesto(e.target.checked)}
                  className="size-4 accent-marca-500"
                />
                <span>{t("contieneImpuesto")}</span>
              </span>
              {contieneImpuesto && impuestoTransferencia && (
                <span className="font-mono text-xs font-semibold tabular-nums text-tinta-2">
                  {simbolo}{" "}
                  {impuestoEstimado.toLocaleString("es-DO", { minimumFractionDigits: 2 })}
                </span>
              )}
            </label>
            <p className="pl-6 text-xs text-tinta-3">
              {impuestoTransferencia
                ? `${impuestoTransferencia.nombre} (${impuestoTransferencia.cuentaCodigo} · ${impuestoTransferencia.cuentaNombre})`
                : t("sinImpuestoConfigurado")}
            </p>
          </div>

          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <BotonAsiento
              etiqueta={t("verAsiento")}
              cargar={() => previsualizarAsientoTransaccionBancoAction(construirInput())}
            />

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAbierto(false)}
                disabled={enCurso}
              >
                {t("cancelar")}
              </Button>
              <Button
                type="submit"
                disabled={enCurso || !cuentaContrapartidaId || !(montoNum > 0)}
              >
                {enCurso ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                {t("guardar")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
