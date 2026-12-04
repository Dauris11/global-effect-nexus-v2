"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  FileText,
  Loader2,
  Printer,
  Wallet,
} from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { BotonAsiento } from "@/components/contabilidad/asiento/boton-asiento";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { imprimirVolanteVacaciones } from "@/lib/contabilidad/imprimir-volante-vacaciones";
import {
  aplicarMascaraFechaDdMmYyyy,
  parsearFechaDdMmYyyy,
} from "@/lib/contabilidad/nomina-empleados";
import {
  calcularDiasHabilesVacaciones,
  calcularVacaciones,
  DIVISOR_SALARIO_DIARIO,
  type TasasTssVacaciones,
} from "@/lib/contabilidad/nomina-vacaciones";
import { fechaDdMmYyyy } from "@/lib/fechas";
import {
  anularFormularioVacacionesAction,
  asientoDeVacacionAction,
  registrarFormularioVacacionesAction,
} from "@/server/contabilidad/nomina/vacaciones/acciones";
import type {
  BancoParaVacaciones,
  EmpleadoParaVacaciones,
  FormularioVacacionesRegistro,
} from "@/server/contabilidad/nomina/vacaciones/consultas";

function formatoRd(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function VistaFormulariosNomina({
  empleados,
  bancos,
  formularios,
  tasas,
  fechaHoyDdMmYyyy,
  anioActual,
  mesActual,
}: {
  empleados: EmpleadoParaVacaciones[];
  bancos: BancoParaVacaciones[];
  formularios: FormularioVacacionesRegistro[];
  tasas: TasasTssVacaciones;
  fechaHoyDdMmYyyy: string;
  anioActual: number;
  mesActual: number;
}) {
  const t = useTranslations("contab.nomina.formularios");
  const tMeses = useTranslations("contab.presupuesto.meses");
  const tEstados = useTranslations("estados");
  const router = useRouter();

  const [tipoFormulario, setTipoFormulario] = useState<"vacaciones">("vacaciones");
  const [empleadoId, setEmpleadoId] = useState<string>(empleados[0]?.id ?? "");
  const [fechaSalida, setFechaSalida] = useState<string>(fechaHoyDdMmYyyy);
  const [fechaEntrada, setFechaEntrada] = useState<string>(fechaHoyDdMmYyyy);
  const [diasHabilesTexto, setDiasHabilesTexto] = useState<string>(() => {
    const iso = parsearFechaDdMmYyyy(fechaHoyDdMmYyyy);
    const calculado = iso ? calcularDiasHabilesVacaciones(iso, iso) : 1;
    return String(calculado > 0 ? calculado : 1);
  });
  const [periodoMes, setPeriodoMes] = useState<number>(mesActual);
  const [periodoAnio, setPeriodoAnio] = useState<number>(anioActual);
  const [cuentaBancariaId, setCuentaBancariaId] = useState<string>(bancos[0]?.id ?? "");

  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [registrando, iniciarRegistro] = useTransition();

  // Diálogo de anulación
  const [anulandoRegistro, setAnulandoRegistro] = useState<FormularioVacacionesRegistro | null>(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState("");
  const [errorAnulacion, setErrorAnulacion] = useState<string | null>(null);
  const [procesandoAnulacion, iniciarAnulacion] = useTransition();

  const empleadoSeleccionado = useMemo(
    () => empleados.find((e) => e.id === empleadoId) ?? null,
    [empleados, empleadoId],
  );

  const diasHabilesNumero = useMemo(() => {
    const n = Math.trunc(Number(diasHabilesTexto));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [diasHabilesTexto]);

  const calculo = useMemo(
    () =>
      calcularVacaciones({
        salarioMensualBase: empleadoSeleccionado?.salario_base ?? 0,
        diasHabiles: diasHabilesNumero,
        cotizaTss: empleadoSeleccionado?.cotiza_tss ?? true,
        tasas,
      }),
    [empleadoSeleccionado, diasHabilesNumero, tasas],
  );

  const aniosDisponibles = useMemo(
    () => [anioActual - 1, anioActual, anioActual + 1],
    [anioActual],
  );

  function actualizarFechasYDias(nuevaSalida: string, nuevaEntrada: string) {
    const isoSalida = parsearFechaDdMmYyyy(nuevaSalida);
    const isoEntrada = parsearFechaDdMmYyyy(nuevaEntrada);
    if (isoSalida && isoEntrada && isoEntrada >= isoSalida) {
      const calculados = calcularDiasHabilesVacaciones(isoSalida, isoEntrada);
      if (calculados > 0) {
        setDiasHabilesTexto(String(calculados));
      }
    }
  }

  function manejarCambioSalida(valor: string) {
    const enmascarado = aplicarMascaraFechaDdMmYyyy(valor);
    setFechaSalida(enmascarado);
    actualizarFechasYDias(enmascarado, fechaEntrada);
  }

  function manejarCambioEntrada(valor: string) {
    const enmascarado = aplicarMascaraFechaDdMmYyyy(valor);
    setFechaEntrada(enmascarado);
    actualizarFechasYDias(fechaSalida, enmascarado);
  }

  function manejarSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAviso(null);

    if (!empleadoSeleccionado) {
      setAviso({ tipo: "error", texto: t("errores.empleado_requerido") });
      return;
    }
    const isoSalida = parsearFechaDdMmYyyy(fechaSalida);
    const isoEntrada = parsearFechaDdMmYyyy(fechaEntrada);
    if (!isoSalida || !isoEntrada || isoEntrada < isoSalida) {
      setAviso({ tipo: "error", texto: t("errores.fechas_invalidas") });
      return;
    }
    if (diasHabilesNumero < 1 || diasHabilesNumero > 60) {
      setAviso({ tipo: "error", texto: t("errores.dias_invalidos") });
      return;
    }
    if (!cuentaBancariaId) {
      setAviso({ tipo: "error", texto: t("errores.banco_requerido") });
      return;
    }

    iniciarRegistro(async () => {
      const res = await registrarFormularioVacacionesAction({
        empleadoId: empleadoSeleccionado.id,
        fechaSalida,
        fechaEntrada,
        diasHabiles: diasHabilesNumero,
        periodoAnio,
        periodoMes,
        cuentaBancariaId,
      });

      if (!res.ok) {
        const textoBase = t(`errores.${res.error}` as never);
        setAviso({
          tipo: "error",
          texto: res.detalle ? `${textoBase} (${res.detalle})` : textoBase,
        });
        return;
      }

      setAviso({
        tipo: "ok",
        texto: t("registradoOk", { folio: res.folio ?? "" }),
      });
      router.refresh();
    });
  }

  function manejarImprimir(r: FormularioVacacionesRegistro) {
    imprimirVolanteVacaciones({
      numero: r.folio,
      empleadoCodigo: r.empleado_codigo,
      empleadoNombre: r.empleado_nombre,
      empleadoDocumento: r.empleado_documento,
      cargo: r.empleado_cargo,
      programa: r.programa_nombre,
      salarioMensualBase: r.salario_mensual_base,
      salarioDiario: r.salario_diario,
      fechaSalidaIso: r.fecha_salida,
      fechaEntradaIso: r.fecha_entrada,
      diasHabiles: r.dias_habiles,
      periodoLabel: `${tMeses(String(r.periodo_mes))} ${r.periodo_anio}`,
      cuentaBancariaNombre: `${r.cuenta_bancaria_nombre} (${r.cuenta_bancaria_moneda})`,
      montoBruto: r.monto_bruto,
      deduccionAfp: r.deduccion_afp,
      deduccionSfs: r.deduccion_sfs,
      totalTssEmpleado: r.total_tss_empleado,
      netoPagar: r.neto_pagar,
      estadoLabel: tEstados(r.estado),
      fechaEmisionIso: r.creado_en,
      realizadoPor: r.creado_por_nombre,
    });
  }

  function confirmarAnulacion() {
    if (!anulandoRegistro) return;
    if (motivoAnulacion.trim().length < 5) {
      setErrorAnulacion(t("errores.motivo_requerido"));
      return;
    }
    setErrorAnulacion(null);
    iniciarAnulacion(async () => {
      const res = await anularFormularioVacacionesAction({
        id: anulandoRegistro.id,
        motivo: motivoAnulacion.trim(),
      });
      if (!res.ok) {
        const textoBase = t(`errores.${res.error}` as never);
        setErrorAnulacion(res.detalle ? `${textoBase} (${res.detalle})` : textoBase);
        return;
      }
      const folioAnulado = anulandoRegistro.folio;
      setAnulandoRegistro(null);
      setMotivoAnulacion("");
      setAviso({ tipo: "ok", texto: t("anuladoOk", { folio: folioAnulado }) });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Selector de tipo de formulario */}
      <div className="rounded-xl border border-linea bg-card p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5 sm:max-w-sm w-full">
            <Label htmlFor="tipo-formulario-nomina" className="text-sm font-medium text-tinta">
              {t("tipoFormulario")}
            </Label>
            <Select
              value={tipoFormulario}
              onValueChange={(v) => setTipoFormulario(v as "vacaciones")}
            >
              <SelectTrigger id="tipo-formulario-nomina" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vacaciones">{t("tipos.vacaciones")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-tinta-2">{t("vacaciones.ayudaContable")}</p>
        </div>

        {aviso && (
          <div
            role={aviso.tipo === "error" ? "alert" : "status"}
            className={
              aviso.tipo === "error"
                ? "rounded-lg border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger-fg"
                : "rounded-lg border border-status-success-border bg-status-success-bg px-3.5 py-2.5 text-sm text-status-success-fg"
            }
          >
            {aviso.texto}
          </div>
        )}

        {/* Formulario de Vacaciones */}
        {tipoFormulario === "vacaciones" && (
          <form onSubmit={manejarSubmit} className="space-y-5 border-t border-linea pt-5">
            {/* Fila 1: Empleado + Salario Mensual Base + Salario Diario */}
            <div className="grid gap-4 md:grid-cols-12 items-end">
              <div className="space-y-1.5 md:col-span-6">
                <Label htmlFor="vac-empleado" className="text-sm font-medium text-tinta">
                  {t("vacaciones.empleado")}
                </Label>
                <Select value={empleadoId} onValueChange={setEmpleadoId}>
                  <SelectTrigger id="vac-empleado" className="w-full">
                    <SelectValue placeholder={t("vacaciones.seleccionarEmpleado")} />
                  </SelectTrigger>
                  <SelectContent>
                    {empleados.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.codigo_empleado} · {e.nombre_completo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="vac-salario-base" className="text-sm font-medium text-tinta">
                  {t("vacaciones.salarioBase")}
                </Label>
                <Input
                  id="vac-salario-base"
                  readOnly
                  tabIndex={-1}
                  value={
                    empleadoSeleccionado ? formatoRd(empleadoSeleccionado.salario_base) : "—"
                  }
                  className="bg-muted/40 font-mono tabular-nums text-tinta-2"
                />
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="vac-salario-diario" className="text-sm font-medium text-tinta">
                  {t("vacaciones.salarioDiario", { divisor: String(DIVISOR_SALARIO_DIARIO) })}
                </Label>
                <Input
                  id="vac-salario-diario"
                  readOnly
                  tabIndex={-1}
                  value={empleadoSeleccionado ? formatoRd(calculo.salarioDiario) : "—"}
                  className="bg-muted/40 font-mono tabular-nums text-tinta-2"
                />
              </div>
            </div>

            {/* Fila 2: Fecha de Salida + Fecha de Entrada + Días Hábiles + Período + Cuenta Bancaria */}
            <div className="grid gap-4 md:grid-cols-12 items-end">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="vac-salida" className="text-sm font-medium text-tinta">
                  {t("vacaciones.fechaSalida")}
                </Label>
                <Input
                  id="vac-salida"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="DD/MM/YYYY"
                  required
                  value={fechaSalida}
                  onChange={(e) => manejarCambioSalida(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="vac-entrada" className="text-sm font-medium text-tinta">
                  {t("vacaciones.fechaEntrada")}
                </Label>
                <Input
                  id="vac-entrada"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="DD/MM/YYYY"
                  required
                  value={fechaEntrada}
                  onChange={(e) => manejarCambioEntrada(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="vac-dias" className="text-sm font-medium text-tinta">
                  {t("vacaciones.diasHabiles")}
                </Label>
                <Input
                  id="vac-dias"
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  required
                  value={diasHabilesTexto}
                  onChange={(e) => setDiasHabilesTexto(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label className="text-sm font-medium text-tinta">
                  {t("vacaciones.periodoNomina")}
                </Label>
                <div className="grid grid-cols-[1fr_92px] gap-2">
                  <Select
                    value={String(periodoMes)}
                    onValueChange={(v) => setPeriodoMes(Number(v))}
                  >
                    <SelectTrigger aria-label={t("vacaciones.mes")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                        <SelectItem key={m} value={String(m)}>
                          {tMeses(String(m))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={String(periodoAnio)}
                    onValueChange={(v) => setPeriodoAnio(Number(v))}
                  >
                    <SelectTrigger aria-label={t("vacaciones.anio")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {aniosDisponibles.map((a) => (
                        <SelectItem key={a} value={String(a)}>
                          {a}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="vac-banco" className="text-sm font-medium text-tinta">
                  {t("vacaciones.cuentaBancaria")}
                </Label>
                <Select value={cuentaBancariaId} onValueChange={setCuentaBancariaId}>
                  <SelectTrigger id="vac-banco" className="w-full">
                    <SelectValue placeholder={t("vacaciones.seleccionarBanco")} />
                  </SelectTrigger>
                  <SelectContent>
                    {bancos.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.nombre} ({b.moneda})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Cálculos automáticos en pantalla: 3 indicadores + Neto a Pagar Anticipado */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("vacaciones.indicadorBruto")}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  {formatoRd(calculo.montoBruto)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("vacaciones.formulaBruto", {
                    dias: diasHabilesNumero,
                    diario: formatoRd(calculo.salarioDiario),
                  })}
                </p>
              </div>

              <div className="rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("vacaciones.indicadorAfp", {
                    pct: (tasas.afpEmpleado * 100).toFixed(2),
                  })}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  - {formatoRd(calculo.deduccionAfp)}
                </p>
                <p className="mt-1 text-xs text-tinta-2">
                  {t("vacaciones.subtituloDeduccionTss")}
                </p>
              </div>

              <div className="rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("vacaciones.indicadorSfs", {
                    pct: (tasas.sfsEmpleado * 100).toFixed(2),
                  })}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  - {formatoRd(calculo.deduccionSfs)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("vacaciones.totalTssResumen", {
                    total: formatoRd(calculo.totalTssEmpleado),
                  })}
                </p>
              </div>

              <div className="rounded-lg border border-marca-300 bg-marca-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-marca-700 flex items-center gap-1.5">
                  <Wallet className="size-3.5" />
                  {t("vacaciones.netoAnticipado")}
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-marca-700">
                  {formatoRd(calculo.netoPagar)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("vacaciones.puentePatronalResumen", {
                    monto: formatoRd(calculo.totalTssPatronal),
                  })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <Button
                type="submit"
                disabled={
                  registrando ||
                  !empleadoSeleccionado ||
                  !cuentaBancariaId ||
                  diasHabilesNumero < 1
                }
              >
                {registrando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                {t("vacaciones.registrarBoton")}
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Tabla inferior con todos los formularios de vacaciones registrados */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="texto-titulo-seccion flex items-center gap-2 text-tinta">
            <CalendarDays className="size-5 text-tinta-2" />
            {t("tabla.titulo")}
          </h2>
        </div>

        {formularios.length === 0 ? (
          <EmptyState
            readOnly
            icon={FileText}
            title={t("tabla.vacioTitulo")}
            description={t("tabla.vacioDescripcion")}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs">
            <table className="w-full min-w-[1060px] text-left text-sm">
              <thead className="border-b border-linea bg-muted text-xs font-semibold text-tinta-2">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colFolio")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colEmpleado")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colFechas")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colDias")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colPeriodo")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colBanco")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colBruto")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colTss")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colNeto")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colEstado")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colAcciones")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {formularios.map((r) => (
                  <tr key={r.id} className="hover:bg-surface-2/50">
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-tinta">
                      {r.folio}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="block font-medium text-tinta">{r.empleado_nombre}</span>
                      <span className="block font-mono text-xs text-tinta-2">
                        {r.empleado_codigo} · {formatoRd(r.salario_mensual_base)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-tinta-2">
                      {fechaDdMmYyyy(r.fecha_salida)} → {fechaDdMmYyyy(r.fecha_entrada)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta">
                      {r.dias_habiles}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-tinta-2">
                      <span className="block">
                        {tMeses(String(r.periodo_mes))} {r.periodo_anio}
                      </span>
                      {r.nomina_codigo && (
                        <span className="block font-mono text-xs text-tinta-3">
                          {r.nomina_codigo}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-tinta-2">
                      {r.cuenta_bancaria_nombre}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta">
                      {formatoRd(r.monto_bruto)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                      <span className="block">{formatoRd(r.total_tss_empleado)}</span>
                      <span className="block text-[11px] text-tinta-3">
                        AFP {formatoRd(r.deduccion_afp)} · SFS {formatoRd(r.deduccion_sfs)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-marca-700">
                      {formatoRd(r.neto_pagar)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <StatusBadge status={r.estado} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {r.asiento_id && (
                          <BotonAsiento
                            size="sm"
                            cargar={() => asientoDeVacacionAction(r.id)}
                          />
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => manejarImprimir(r)}
                          title={t("tabla.imprimirVolante")}
                        >
                          <Printer className="size-3.5" />
                          {t("tabla.imprimir")}
                        </Button>
                        {r.estado === "pendiente_aplicar" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAnulandoRegistro(r);
                              setMotivoAnulacion("");
                              setErrorAnulacion(null);
                            }}
                            title={t("tabla.anular")}
                          >
                            <Ban className="size-3.5 text-status-danger" />
                            {t("tabla.anular")}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de confirmación de anulación */}
      <Dialog
        open={anulandoRegistro !== null}
        onOpenChange={(open) => {
          if (!open && !procesandoAnulacion) {
            setAnulandoRegistro(null);
            setErrorAnulacion(null);
          }
        }}
      >
        <DialogContent className="md:max-w-md">
          {anulandoRegistro && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("anularDialogo.titulo", { folio: anulandoRegistro.folio })}
                </DialogTitle>
                <DialogDescription>
                  {t("anularDialogo.descripcion", {
                    empleado: anulandoRegistro.empleado_nombre,
                    neto: formatoRd(anulandoRegistro.neto_pagar),
                  })}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <Label htmlFor="motivo-anulacion-vac" className="text-sm font-medium text-tinta">
                  {t("anularDialogo.motivo")}
                </Label>
                <Textarea
                  id="motivo-anulacion-vac"
                  rows={3}
                  maxLength={400}
                  value={motivoAnulacion}
                  onChange={(e) => {
                    setMotivoAnulacion(e.target.value);
                    setErrorAnulacion(null);
                  }}
                  placeholder={t("anularDialogo.motivoPlaceholder")}
                />
                {errorAnulacion && (
                  <p className="text-xs text-status-danger-fg">{errorAnulacion}</p>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={procesandoAnulacion}
                  onClick={() => setAnulandoRegistro(null)}
                >
                  {t("anularDialogo.cancelar")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={procesandoAnulacion || motivoAnulacion.trim().length < 5}
                  onClick={confirmarAnulacion}
                >
                  {procesandoAnulacion ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Ban className="size-4" />
                  )}
                  {t("anularDialogo.confirmar")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
