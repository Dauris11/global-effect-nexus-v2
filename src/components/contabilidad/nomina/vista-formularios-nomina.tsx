"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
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
import { imprimirVolanteTardanza } from "@/lib/contabilidad/imprimir-volante-tardanza";
import { imprimirVolanteVacaciones } from "@/lib/contabilidad/imprimir-volante-vacaciones";
import {
  aplicarMascaraFechaDdMmYyyy,
  parsearFechaDdMmYyyy,
} from "@/lib/contabilidad/nomina-empleados";
import {
  calcularHorasEntreHorarios,
  calcularTardanzaPermiso,
  HORAS_JORNADA_DIARIA,
} from "@/lib/contabilidad/nomina-tardanzas";
import {
  calcularDiasHabilesVacaciones,
  calcularVacaciones,
  DIVISOR_SALARIO_DIARIO,
  type TasasTssVacaciones,
} from "@/lib/contabilidad/nomina-vacaciones";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import {
  anularTardanzaPermisoAction,
  registrarTardanzaPermisoAction,
} from "@/server/contabilidad/nomina/tardanzas/acciones";
import type { FormularioTardanzaRegistro } from "@/server/contabilidad/nomina/tardanzas/consultas";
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

import { Paginado } from "@/components/app/paginado";
type TipoFormularioNomina = "vacaciones" | "tardanzas";
type FiltroTipoTabla = "todos" | TipoFormularioNomina;

type FilaFormularioUnificada =
  | {
      tipo: "vacaciones";
      claveOrden: string;
      folio: string;
      registro: FormularioVacacionesRegistro;
    }
  | {
      tipo: "tardanzas";
      claveOrden: string;
      folio: string;
      registro: FormularioTardanzaRegistro;
    };

const CLASE_ETIQUETA =
  "flex min-h-5 items-end text-sm font-medium leading-tight text-tinta";
const CLASE_CONTROL = "h-10 px-3 text-sm sm:text-sm";
const CLASE_CONTROL_ANIO =
  "h-10 w-full min-w-[85px] gap-1 px-2.5 text-sm sm:text-sm font-mono tabular-nums";

function formatoRd(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function VistaFormulariosNomina({
  empleados,
  bancos,
  formulariosVacaciones,
  formulariosTardanzas,
  esNominaQuincenal,
  tasas,
  fechaHoyDdMmYyyy,
  anioActual,
  mesActual,
}: {
  empleados: EmpleadoParaVacaciones[];
  bancos: BancoParaVacaciones[];
  formulariosVacaciones: FormularioVacacionesRegistro[];
  formulariosTardanzas: FormularioTardanzaRegistro[];
  esNominaQuincenal: boolean;
  tasas: TasasTssVacaciones;
  fechaHoyDdMmYyyy: string;
  anioActual: number;
  mesActual: number;
}) {
  const t = useTranslations("contab.nomina.formularios");
  const tMeses = useTranslations("contab.presupuesto.meses");
  const tEstados = useTranslations("estados");
  const router = useRouter();

  const [tipoFormulario, setTipoFormulario] = useState<TipoFormularioNomina>("vacaciones");
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipoTabla>("todos");

  // Campos compartidos / Vacaciones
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

  // Campos específicos de Tardanzas o Permisos
  const [fechaEvento, setFechaEvento] = useState<string>(fechaHoyDdMmYyyy);
  const [horaSalida, setHoraSalida] = useState<string>("08:00");
  const [horaEntrada, setHoraEntrada] = useState<string>("09:00");
  const [horasDescontarTexto, setHorasDescontarTexto] = useState<string>("1.00");
  const [periodoQuincena, setPeriodoQuincena] = useState<number>(1);
  const [motivoTardanza, setMotivoTardanza] = useState<string>("");

  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [registrando, iniciarRegistro] = useTransition();

  // Diálogo de anulación (unificado para ambos tipos)
  const [anulandoFila, setAnulandoFila] = useState<FilaFormularioUnificada | null>(null);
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

  const horasDescontarNumero = useMemo(() => {
    const n = Number(horasDescontarTexto.replace(/,/g, "."));
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  }, [horasDescontarTexto]);

  const calculoVacaciones = useMemo(
    () =>
      calcularVacaciones({
        salarioMensualBase: empleadoSeleccionado?.salario_base ?? 0,
        diasHabiles: diasHabilesNumero,
        cotizaTss: empleadoSeleccionado?.cotiza_tss ?? true,
        tasas,
      }),
    [empleadoSeleccionado, diasHabilesNumero, tasas],
  );

  const calculoTardanza = useMemo(
    () =>
      calcularTardanzaPermiso({
        salarioMensualBase: empleadoSeleccionado?.salario_base ?? 0,
        horasDescontar: horasDescontarNumero,
      }),
    [empleadoSeleccionado, horasDescontarNumero],
  );

  const aniosDisponibles = useMemo(
    () => [anioActual - 1, anioActual, anioActual + 1],
    [anioActual],
  );

  // Tabla unificada ordenada del más reciente al más antiguo
  const filasUnificadas = useMemo<FilaFormularioUnificada[]>(() => {
    const todas: FilaFormularioUnificada[] = [
      ...formulariosVacaciones.map((r) => ({
        tipo: "vacaciones" as const,
        claveOrden: `${r.creado_en}-${String(r.numero).padStart(8, "0")}`,
        folio: r.folio,
        registro: r,
      })),
      ...formulariosTardanzas.map((r) => ({
        tipo: "tardanzas" as const,
        claveOrden: `${r.creado_en}-${String(r.numero).padStart(8, "0")}`,
        folio: r.folio,
        registro: r,
      })),
    ];
    return todas.sort((a, b) => b.claveOrden.localeCompare(a.claveOrden));
  }, [formulariosVacaciones, formulariosTardanzas]);

  const filasVisibles = useMemo(() => {
    if (filtroTipo === "todos") return filasUnificadas;
    return filasUnificadas.filter((f) => f.tipo === filtroTipo);
  }, [filasUnificadas, filtroTipo]);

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

  function manejarCambioHoraSalida(nuevaHora: string) {
    setHoraSalida(nuevaHora);
    const calculadas = calcularHorasEntreHorarios(nuevaHora, horaEntrada);
    if (calculadas > 0) {
      setHorasDescontarTexto(calculadas.toFixed(2));
    }
  }

  function manejarCambioHoraEntrada(nuevaHora: string) {
    setHoraEntrada(nuevaHora);
    const calculadas = calcularHorasEntreHorarios(horaSalida, nuevaHora);
    if (calculadas > 0) {
      setHorasDescontarTexto(calculadas.toFixed(2));
    }
  }

  function etiquetaPeriodo(mes: number, anio: number, quincena?: number | null): string {
    const base = `${tMeses(String(mes))} ${anio}`;
    if (quincena === 1) return `${base} · ${t("tardanzas.primeraQuincena")}`;
    if (quincena === 2) return `${base} · ${t("tardanzas.segundaQuincena")}`;
    return base;
  }

  function manejarSubmitVacaciones(e: React.FormEvent<HTMLFormElement>) {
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

  function manejarSubmitTardanza(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAviso(null);

    if (!empleadoSeleccionado) {
      setAviso({ tipo: "error", texto: t("errores.empleado_requerido") });
      return;
    }
    const isoEvento = parsearFechaDdMmYyyy(fechaEvento);
    if (!isoEvento) {
      setAviso({ tipo: "error", texto: t("errores.fecha_invalida") });
      return;
    }
    if (horasDescontarNumero <= 0 || horasDescontarNumero > 240) {
      setAviso({ tipo: "error", texto: t("errores.horas_invalidas") });
      return;
    }

    iniciarRegistro(async () => {
      const res = await registrarTardanzaPermisoAction({
        empleadoId: empleadoSeleccionado.id,
        fechaEvento,
        horaSalida,
        horaEntrada,
        horasDescontar: horasDescontarNumero,
        periodoAnio,
        periodoMes,
        periodoQuincena: esNominaQuincenal ? periodoQuincena : null,
        motivo: motivoTardanza.trim() || undefined,
      });

      if (!res.ok) {
        const textoBase = t(`errores.${res.error}` as never);
        setAviso({
          tipo: "error",
          texto: res.detalle ? `${textoBase} (${res.detalle})` : textoBase,
        });
        return;
      }

      setMotivoTardanza("");
      setAviso({
        tipo: "ok",
        texto: t("tardanzas.registradoOk", { folio: res.folio ?? "" }),
      });
      router.refresh();
    });
  }

  function manejarImprimirVacacion(r: FormularioVacacionesRegistro) {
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
      periodoLabel: etiquetaPeriodo(r.periodo_mes, r.periodo_anio),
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

  function manejarImprimirTardanza(r: FormularioTardanzaRegistro) {
    imprimirVolanteTardanza({
      numero: r.folio,
      empleadoCodigo: r.empleado_codigo,
      empleadoNombre: r.empleado_nombre,
      empleadoDocumento: r.empleado_documento,
      cargo: r.empleado_cargo,
      programa: r.programa_nombre,
      salarioMensualBase: r.salario_mensual_base,
      salarioDiario: r.salario_diario,
      valorHoraOrdinaria: r.valor_hora_ordinaria,
      fechaEventoIso: r.fecha_evento,
      horaSalida: r.hora_salida,
      horaEntrada: r.hora_entrada,
      horasDescontar: r.horas_descontar,
      periodoLabel: etiquetaPeriodo(r.periodo_mes, r.periodo_anio, r.periodo_quincena),
      montoDescuento: r.monto_descuento,
      motivo: r.motivo,
      estadoLabel: tEstados(r.estado),
      fechaEmisionIso: r.creado_en,
      realizadoPor: r.creado_por_nombre,
    });
  }

  function confirmarAnulacion() {
    if (!anulandoFila) return;
    if (motivoAnulacion.trim().length < 5) {
      setErrorAnulacion(t("errores.motivo_requerido"));
      return;
    }
    setErrorAnulacion(null);
    iniciarAnulacion(async () => {
      const res =
        anulandoFila.tipo === "vacaciones"
          ? await anularFormularioVacacionesAction({
              id: anulandoFila.registro.id,
              motivo: motivoAnulacion.trim(),
            })
          : await anularTardanzaPermisoAction({
              id: anulandoFila.registro.id,
              motivo: motivoAnulacion.trim(),
            });

      if (!res.ok) {
        const textoBase = t(`errores.${res.error}` as never);
        setErrorAnulacion(res.detalle ? `${textoBase} (${res.detalle})` : textoBase);
        return;
      }

      const folioAnulado = anulandoFila.folio;
      const tipoAnulado = anulandoFila.tipo;
      setAnulandoFila(null);
      setMotivoAnulacion("");
      setAviso({
        tipo: "ok",
        texto:
          tipoAnulado === "vacaciones"
            ? t("anuladoOk", { folio: folioAnulado })
            : t("tardanzas.anuladoOk", { folio: folioAnulado }),
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Selector de tipo de formulario + aviso lateral dinámico */}
      <div className="rounded-xl border border-linea bg-card p-6 shadow-xs space-y-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="flex flex-col gap-1.5 md:col-span-5">
            <Label htmlFor="tipo-formulario-nomina" className={CLASE_ETIQUETA}>
              {t("tipoFormulario")}
            </Label>
            <Select
              value={tipoFormulario}
              onValueChange={(v) => {
                setTipoFormulario(v as TipoFormularioNomina);
                setAviso(null);
              }}
            >
              <SelectTrigger
                id="tipo-formulario-nomina"
                className={cn(CLASE_CONTROL, "w-full")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vacaciones">{t("tipos.vacaciones")}</SelectItem>
                <SelectItem value="tardanzas">{t("tipos.tardanzas")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center md:col-span-7 md:min-h-10">
            <p className="text-xs leading-relaxed text-tinta-2">
              {tipoFormulario === "vacaciones"
                ? t("vacaciones.ayudaContable")
                : t("tardanzas.ayudaContable")}
            </p>
          </div>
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

        {/* 1) Formulario de Vacaciones */}
        {tipoFormulario === "vacaciones" && (
          <form onSubmit={manejarSubmitVacaciones} className="space-y-4 border-t border-linea pt-5">
            {/* Fila 2: Empleado + Salario Mensual Base + Salario Diario */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="flex flex-col gap-1.5 md:col-span-6">
                <Label htmlFor="vac-empleado" className={CLASE_ETIQUETA}>
                  {t("vacaciones.empleado")}
                </Label>
                <Select value={empleadoId} onValueChange={setEmpleadoId}>
                  <SelectTrigger id="vac-empleado" className={cn(CLASE_CONTROL, "w-full")}>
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

              <div className="flex flex-col gap-1.5 md:col-span-3">
                <Label htmlFor="vac-salario-base" className={CLASE_ETIQUETA}>
                  {t("vacaciones.salarioBase")}
                </Label>
                <Input
                  id="vac-salario-base"
                  readOnly
                  tabIndex={-1}
                  value={
                    empleadoSeleccionado ? formatoRd(empleadoSeleccionado.salario_base) : "—"
                  }
                  className={cn(CLASE_CONTROL, "bg-muted/40 font-mono tabular-nums text-tinta-2")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-3">
                <Label htmlFor="vac-salario-diario" className={CLASE_ETIQUETA}>
                  {t("vacaciones.salarioDiario", { divisor: String(DIVISOR_SALARIO_DIARIO) })}
                </Label>
                <Input
                  id="vac-salario-diario"
                  readOnly
                  tabIndex={-1}
                  value={empleadoSeleccionado ? formatoRd(calculoVacaciones.salarioDiario) : "—"}
                  className={cn(CLASE_CONTROL, "bg-muted/40 font-mono tabular-nums text-tinta-2")}
                />
              </div>
            </div>

            {/* Fila 3: Fecha de Salida + Fecha de Entrada + Días Hábiles + Período + Cuenta Bancaria */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="vac-salida" className={CLASE_ETIQUETA}>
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
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="vac-entrada" className={CLASE_ETIQUETA}>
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
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="vac-dias" className={CLASE_ETIQUETA}>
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
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-3">
                <Label className={CLASE_ETIQUETA}>
                  {t("vacaciones.periodoNomina")}
                </Label>
                <div className="grid grid-cols-[minmax(0,13fr)_minmax(85px,7fr)] gap-2">
                  <Select
                    value={String(periodoMes)}
                    onValueChange={(v) => setPeriodoMes(Number(v))}
                  >
                    <SelectTrigger
                      aria-label={t("vacaciones.mes")}
                      className={cn(CLASE_CONTROL, "w-full")}
                    >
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
                    <SelectTrigger
                      aria-label={t("vacaciones.anio")}
                      className={CLASE_CONTROL_ANIO}
                    >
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

              <div className="flex flex-col gap-1.5 md:col-span-3">
                <Label htmlFor="vac-banco" className={CLASE_ETIQUETA}>
                  {t("vacaciones.cuentaBancaria")}
                </Label>
                <Select value={cuentaBancariaId} onValueChange={setCuentaBancariaId}>
                  <SelectTrigger id="vac-banco" className={cn(CLASE_CONTROL, "w-full")}>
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

            {/* Fila 4: Tarjetas de resumen (4 columnas iguales, misma altura) */}
            <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
              <div className="flex h-full flex-col justify-between rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("vacaciones.indicadorBruto")}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  {formatoRd(calculoVacaciones.montoBruto)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("vacaciones.formulaBruto", {
                    dias: diasHabilesNumero,
                    diario: formatoRd(calculoVacaciones.salarioDiario),
                  })}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("vacaciones.indicadorAfp", {
                    pct: (tasas.afpEmpleado * 100).toFixed(2),
                  })}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  - {formatoRd(calculoVacaciones.deduccionAfp)}
                </p>
                <p className="mt-1 text-xs text-tinta-2">
                  {t("vacaciones.subtituloDeduccionTss")}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("vacaciones.indicadorSfs", {
                    pct: (tasas.sfsEmpleado * 100).toFixed(2),
                  })}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  - {formatoRd(calculoVacaciones.deduccionSfs)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("vacaciones.totalTssResumen", {
                    total: formatoRd(calculoVacaciones.totalTssEmpleado),
                  })}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-lg border border-marca-300 bg-marca-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-marca-700 flex items-center gap-1.5">
                  <Wallet className="size-3.5 shrink-0" />
                  {t("vacaciones.netoAnticipado")}
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-marca-700">
                  {formatoRd(calculoVacaciones.netoPagar)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("vacaciones.puentePatronalResumen", {
                    monto: formatoRd(calculoVacaciones.totalTssPatronal),
                  })}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                className="h-10"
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

        {/* 2) Formulario de Tardanzas o Permisos */}
        {tipoFormulario === "tardanzas" && (
          <form onSubmit={manejarSubmitTardanza} className="space-y-4 border-t border-linea pt-5">
            {/* Fila 2: Empleado + Salario Mensual Base + Salario Diario + Valor Hora Ordinaria */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="flex flex-col gap-1.5 md:col-span-6">
                <Label htmlFor="tard-empleado" className={CLASE_ETIQUETA}>
                  {t("vacaciones.empleado")}
                </Label>
                <Select value={empleadoId} onValueChange={setEmpleadoId}>
                  <SelectTrigger id="tard-empleado" className={cn(CLASE_CONTROL, "w-full")}>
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

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-salario-base" className={CLASE_ETIQUETA}>
                  {t("vacaciones.salarioBase")}
                </Label>
                <Input
                  id="tard-salario-base"
                  readOnly
                  tabIndex={-1}
                  value={
                    empleadoSeleccionado ? formatoRd(empleadoSeleccionado.salario_base) : "—"
                  }
                  className={cn(CLASE_CONTROL, "bg-muted/40 font-mono tabular-nums text-tinta-2")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-salario-diario" className={CLASE_ETIQUETA}>
                  {t("vacaciones.salarioDiario", { divisor: String(DIVISOR_SALARIO_DIARIO) })}
                </Label>
                <Input
                  id="tard-salario-diario"
                  readOnly
                  tabIndex={-1}
                  value={empleadoSeleccionado ? formatoRd(calculoTardanza.salarioDiario) : "—"}
                  className={cn(CLASE_CONTROL, "bg-muted/40 font-mono tabular-nums text-tinta-2")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-valor-hora" className={CLASE_ETIQUETA}>
                  {t("tardanzas.valorHoraCampo", { horas: String(HORAS_JORNADA_DIARIA) })}
                </Label>
                <Input
                  id="tard-valor-hora"
                  readOnly
                  tabIndex={-1}
                  value={
                    empleadoSeleccionado ? formatoRd(calculoTardanza.valorHoraOrdinaria) : "—"
                  }
                  className={cn(CLASE_CONTROL, "bg-muted/40 font-mono tabular-nums text-tinta-2")}
                />
              </div>
            </div>

            {/* Fila 3: Fecha del evento + Hora Salida + Hora Entrada + Horas a Descontar + Período */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-fecha" className={CLASE_ETIQUETA}>
                  {t("tardanzas.fechaEvento")}
                </Label>
                <Input
                  id="tard-fecha"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="DD/MM/YYYY"
                  required
                  value={fechaEvento}
                  onChange={(e) => setFechaEvento(aplicarMascaraFechaDdMmYyyy(e.target.value))}
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-hora-salida" className={CLASE_ETIQUETA}>
                  {t("tardanzas.horaSalida")}
                </Label>
                <Input
                  id="tard-hora-salida"
                  type="time"
                  required
                  value={horaSalida}
                  onChange={(e) => manejarCambioHoraSalida(e.target.value)}
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-hora-entrada" className={CLASE_ETIQUETA}>
                  {t("tardanzas.horaEntrada")}
                </Label>
                <Input
                  id="tard-hora-entrada"
                  type="time"
                  required
                  value={horaEntrada}
                  onChange={(e) => manejarCambioHoraEntrada(e.target.value)}
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <Label htmlFor="tard-horas" className={CLASE_ETIQUETA}>
                  {t("tardanzas.horasDescontar")}
                </Label>
                <Input
                  id="tard-horas"
                  type="number"
                  min={0.01}
                  max={240}
                  step="0.01"
                  required
                  value={horasDescontarTexto}
                  onChange={(e) => setHorasDescontarTexto(e.target.value)}
                  className={cn(CLASE_CONTROL, "font-mono tabular-nums")}
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-4">
                <Label className={CLASE_ETIQUETA}>
                  {t("vacaciones.periodoNomina")}
                </Label>
                <div
                  className={
                    esNominaQuincenal
                      ? "grid grid-cols-[minmax(0,1fr)_minmax(85px,auto)_minmax(112px,auto)] gap-2"
                      : "grid grid-cols-[minmax(0,13fr)_minmax(85px,7fr)] gap-2"
                  }
                >
                  <Select
                    value={String(periodoMes)}
                    onValueChange={(v) => setPeriodoMes(Number(v))}
                  >
                    <SelectTrigger
                      aria-label={t("vacaciones.mes")}
                      className={cn(CLASE_CONTROL, "w-full")}
                    >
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
                    <SelectTrigger
                      aria-label={t("vacaciones.anio")}
                      className={CLASE_CONTROL_ANIO}
                    >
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
                  {esNominaQuincenal && (
                    <Select
                      value={String(periodoQuincena)}
                      onValueChange={(v) => setPeriodoQuincena(Number(v))}
                    >
                      <SelectTrigger
                        aria-label={t("tardanzas.quincena")}
                        className={cn(CLASE_CONTROL, "w-full px-2.5")}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">{t("tardanzas.primeraQuincena")}</SelectItem>
                        <SelectItem value="2">{t("tardanzas.segundaQuincena")}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>
            </div>

            {/* Fila 4: Motivo / Observación (opcional) — 12 columnas */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="flex flex-col gap-1.5 md:col-span-12">
                <Label htmlFor="tard-motivo" className={CLASE_ETIQUETA}>
                  {t("tardanzas.motivo")}
                </Label>
                <Input
                  id="tard-motivo"
                  type="text"
                  maxLength={250}
                  value={motivoTardanza}
                  onChange={(e) => setMotivoTardanza(e.target.value)}
                  placeholder={t("tardanzas.motivoPlaceholder")}
                  className={CLASE_CONTROL}
                />
              </div>
            </div>

            {/* Fila 5: Tarjetas de resumen financiero (3 columnas iguales, borde a borde) */}
            <div className="grid grid-cols-1 gap-4 pt-1 md:grid-cols-3 items-stretch">
              <div className="flex h-full flex-col justify-between rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("tardanzas.indicadorValorHora")}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  {formatoRd(calculoTardanza.valorHoraOrdinaria)}
                </p>
                <p className="mt-1 text-xs text-tinta-2">
                  {t("tardanzas.formulaValorHora")}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-lg border border-linea bg-surface-2/60 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-tinta-2">
                  {t("tardanzas.indicadorHoras")}
                </p>
                <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-tinta">
                  {t("tardanzas.horasFormato", {
                    horas: horasDescontarNumero.toFixed(2),
                  })}
                </p>
                <p className="mt-1 text-xs text-tinta-2 font-mono tabular-nums">
                  {horaSalida} → {horaEntrada}
                </p>
              </div>

              <div className="flex h-full flex-col justify-between rounded-lg border border-marca-300 bg-marca-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-marca-700 flex items-center gap-1.5">
                  <Clock className="size-3.5 shrink-0" />
                  {t("tardanzas.indicadorMontoDescontar")}
                </p>
                <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-marca-700">
                  {formatoRd(calculoTardanza.montoDescuento)}
                </p>
                <p className="mt-1 text-xs text-tinta-2 tabular-nums">
                  {t("tardanzas.formulaDescuento", {
                    horas: horasDescontarNumero.toFixed(2),
                    valorHora: formatoRd(calculoTardanza.valorHoraOrdinaria),
                  })}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                className="h-10"
                disabled={registrando || !empleadoSeleccionado || horasDescontarNumero <= 0}
              >
                {registrando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                {t("tardanzas.registrarBoton")}
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Tabla unificada inferior: «Formularios» */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="texto-titulo-seccion flex items-center gap-2 text-tinta">
            <FileText className="size-5 text-tinta-2" />
            {t("tabla.titulo")}
          </h2>

          {/* Filtro rápido por tipo de formulario */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={filtroTipo === "todos" ? "default" : "outline"}
              onClick={() => setFiltroTipo("todos")}
            >
              {t("tabla.filtroTodos")} ({filasUnificadas.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filtroTipo === "vacaciones" ? "default" : "outline"}
              onClick={() => setFiltroTipo("vacaciones")}
            >
              <CalendarDays className="size-3.5" />
              {t("tabla.badgeVacaciones")} ({formulariosVacaciones.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filtroTipo === "tardanzas" ? "default" : "outline"}
              onClick={() => setFiltroTipo("tardanzas")}
            >
              <Clock className="size-3.5" />
              {t("tabla.badgeTardanzas")} ({formulariosTardanzas.length})
            </Button>
          </div>
        </div>

        {filasVisibles.length === 0 ? (
          <EmptyState
            readOnly
            icon={FileText}
            title={t("tabla.vacioTitulo")}
            description={t("tabla.vacioDescripcion")}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs">
            <table className="w-full min-w-[1120px] text-left text-sm">
              <thead className="border-b border-linea text-xs font-semibold text-tinta-2">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colFolio")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colTipo")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colEmpleado")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colFechaPeriodo")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colTiempo")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colMonto")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colNomina")}</th>
                  <th className="whitespace-nowrap px-3 py-3">{t("tabla.colEstado")}</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">{t("tabla.colAcciones")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{filasVisibles.map((fila) => {
                  if (fila.tipo === "vacaciones") {
                    const r = fila.registro;
                    return (
                      <tr key={`vac-${r.id}`} className="hover:bg-surface-2/50">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-tinta">
                          {r.folio}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-info-border bg-status-info-bg px-2.5 py-0.5 text-xs font-medium text-status-info-fg">
                            <CalendarDays className="size-3 text-status-info" aria-hidden />
                            {t("tabla.badgeVacaciones")}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="block font-medium text-tinta">{r.empleado_nombre}</span>
                          <span className="block font-mono text-xs text-tinta-2">
                            {r.empleado_codigo} · {r.cuenta_bancaria_nombre}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span className="block font-mono text-xs tabular-nums text-tinta">
                            {fechaDdMmYyyy(r.fecha_salida)} → {fechaDdMmYyyy(r.fecha_entrada)}
                          </span>
                          <span className="block text-xs text-tinta-2">
                            {etiquetaPeriodo(r.periodo_mes, r.periodo_anio)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta">
                          {t("tabla.tiempoDias", { dias: r.dias_habiles })}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                          <span className="block font-semibold text-marca-700">
                            {formatoRd(r.neto_pagar)}
                          </span>
                          <span className="block text-[11px] text-tinta-2">
                            {t("tabla.detalleVacMonto", {
                              bruto: formatoRd(r.monto_bruto),
                              tss: formatoRd(r.total_tss_empleado),
                            })}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-tinta-2">
                          {r.nomina_codigo ?? "—"}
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
                              onClick={() => manejarImprimirVacacion(r)}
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
                                  setAnulandoFila(fila);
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
                    );
                  }

                  const r = fila.registro;
                  return (
                    <tr key={`tard-${r.id}`} className="hover:bg-surface-2/50">
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-tinta">
                        {r.folio}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-status-warning-border bg-status-warning-bg px-2.5 py-0.5 text-xs font-medium text-status-warning-fg">
                          <Clock className="size-3 text-status-warning" aria-hidden />
                          {t("tabla.badgeTardanzas")}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="block font-medium text-tinta">{r.empleado_nombre}</span>
                        <span className="block text-xs text-tinta-2 truncate max-w-[240px]" title={r.motivo ?? undefined}>
                          <span className="font-mono">{r.empleado_codigo}</span>
                          {r.motivo ? ` · ${r.motivo}` : ""}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="block font-mono text-xs tabular-nums text-tinta">
                          {fechaDdMmYyyy(r.fecha_evento)} · {r.hora_salida}–{r.hora_entrada}
                        </span>
                        <span className="block text-xs text-tinta-2">
                          {etiquetaPeriodo(r.periodo_mes, r.periodo_anio, r.periodo_quincena)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta">
                        {t("tardanzas.horasFormato", { horas: r.horas_descontar.toFixed(2) })}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                        <span className="block font-semibold text-status-danger-fg">
                          - {formatoRd(r.monto_descuento)}
                        </span>
                        <span className="block text-[11px] text-tinta-2">
                          {t("tabla.detalleTardMonto", {
                            valorHora: formatoRd(r.valor_hora_ordinaria),
                          })}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-tinta-2">
                        {r.nomina_codigo ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <StatusBadge status={r.estado} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => manejarImprimirTardanza(r)}
                            title={t("tabla.imprimirVolanteTardanza")}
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
                                setAnulandoFila(fila);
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
                  );
                })}</Paginado>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de confirmación de anulación */}
      <Dialog
        open={anulandoFila !== null}
        onOpenChange={(open) => {
          if (!open && !procesandoAnulacion) {
            setAnulandoFila(null);
            setErrorAnulacion(null);
          }
        }}
      >
        <DialogContent className="md:max-w-md">
          {anulandoFila && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("anularDialogo.titulo", { folio: anulandoFila.folio })}
                </DialogTitle>
                <DialogDescription>
                  {anulandoFila.tipo === "vacaciones"
                    ? t("anularDialogo.descripcion", {
                        empleado: anulandoFila.registro.empleado_nombre,
                        neto: formatoRd(anulandoFila.registro.neto_pagar),
                      })
                    : t("anularDialogo.descripcionTardanza", {
                        empleado: anulandoFila.registro.empleado_nombre,
                        monto: formatoRd(anulandoFila.registro.monto_descuento),
                      })}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <Label htmlFor="motivo-anulacion-form" className="text-sm font-medium text-tinta">
                  {t("anularDialogo.motivo")}
                </Label>
                <Textarea
                  id="motivo-anulacion-form"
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
                  onClick={() => setAnulandoFila(null)}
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
