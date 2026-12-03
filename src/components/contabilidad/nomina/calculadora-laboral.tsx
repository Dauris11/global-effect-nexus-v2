"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Calculator, Eraser, Printer, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Interruptor } from "@/components/ui/interruptor";
import { Label } from "@/components/ui/label";
import { imprimirDocumentoPrestaciones } from "@/lib/contabilidad/imprimir-prestaciones";
import { calcularPrestacionesLaborales } from "@/lib/contabilidad/prestaciones";

type FilaSalario = {
  salario: string;
  comisiones: string;
};

function crearFilas(valorBase: string): FilaSalario[] {
  return Array.from({ length: 12 }, () => ({ salario: valorBase, comisiones: "" }));
}

function formatoRD(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Calculadora de Prestaciones Laborales alineada al Ministerio de Trabajo (RD):
 *   - Historial editable de los 12 últimos salarios mensuales + comisiones + botón "Completar"
 *   - Sumatoria, Salario promedio mensual y Salario promedio diario (/ 23.83)
 *   - Switches interactivos en tiempo real para Preaviso, Cesantía, Vacaciones y Salario de Navidad
 *   - Resumen de Tiempo laborado, Sub-Total y Total a Recibir
 */
export function CalculadoraLaboral({ fechaHoyIso }: { fechaHoyIso?: string }) {
  const t = useTranslations("contab.nomina");

  const hoy = fechaHoyIso || "2026-12-02";
  const [cedula, setCedula] = useState("");
  const [nombreSolicitante, setNombreSolicitante] = useState("");
  const [empleador, setEmpleador] = useState("Fundación Global Effect");
  const [fechaIngreso, setFechaIngreso] = useState("2024-01-01");
  const [fechaSalida, setFechaSalida] = useState(hoy);
  const [salarioRapido, setSalarioRapido] = useState("35000");
  const [filas, setFilas] = useState<FilaSalario[]>(() => crearFilas("35000"));

  // Si "Ha sido preavisado" está ACTIVADO (true), el preaviso queda en RD$ 0.00 (ya fue otorgado).
  const [haSidoPreavisado, setHaSidoPreavisado] = useState(false);
  const [incluyeCesantia, setIncluyeCesantia] = useState(true);
  const [incluyeVacaciones, setIncluyeVacaciones] = useState(true);
  const [incluyeRegalia, setIncluyeRegalia] = useState(true);
  const [vacacionesManual, setVacacionesManual] = useState<string>("");

  const resultado = useMemo(() => {
    const salariosMensuales = filas.map((f) => ({
      salario: Number(f.salario.replace(/,/g, "")) || 0,
      comisiones: Number(f.comisiones.replace(/,/g, "")) || 0,
    }));

    const diasVacParsed =
      vacacionesManual.trim() === "" ? undefined : Math.max(0, Number(vacacionesManual) || 0);

    return calcularPrestacionesLaborales({
      salariosMensuales,
      fechaIngreso,
      fechaSalida,
      incluyePreaviso: !haSidoPreavisado,
      incluyeCesantia,
      incluyeVacaciones,
      incluyeRegalia,
      diasVacacionesPendientes: diasVacParsed,
    });
  }, [
    filas,
    fechaIngreso,
    fechaSalida,
    haSidoPreavisado,
    incluyeCesantia,
    incluyeVacaciones,
    incluyeRegalia,
    vacacionesManual,
  ]);

  const manejarImprimir = () => {
    const ultimoSalario =
      filas
        .map((f) => (Number(f.salario) || 0) + (Number(f.comisiones) || 0))
        .filter((v) => v > 0)
        .at(-1) ?? resultado.salarioPromedioMensual;

    imprimirDocumentoPrestaciones({
      cedula,
      nombreSolicitante,
      empleador,
      fechaIngreso,
      fechaSalida,
      salarioActual: ultimoSalario,
      fechaEmisionIso: hoy,
      resultado,
    });
  };

  const completarTodos = () => {
    const limpio = salarioRapido.trim().replace(/[^0-9.]/g, "");
    if (!limpio) return;
    setFilas((prev) => prev.map((f) => ({ ...f, salario: limpio })));
  };

  const limpiarTodos = () => {
    setFilas(crearFilas(""));
    setVacacionesManual("");
  };

  const actualizarFila = (idx: number, campo: "salario" | "comisiones", valor: string) => {
    const limpio = valor.replace(/[^0-9.]/g, "");
    setFilas((prev) => prev.map((f, i) => (i === idx ? { ...f, [campo]: limpio } : f)));
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y fechas */}
      <div className="rounded-xl border border-linea bg-card p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-marca-500/10 text-marca-500">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-tinta">{t("calculadoraTitulo")}</h3>
              <p className="text-xs text-tinta-2">{t("calculadora.subtitulo")}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-linea bg-surface-2 px-3 py-1.5 text-right">
              <div className="text-[11px] uppercase tracking-wider text-tinta-3">
                {t("calculadora.tiempoLaborado")}
              </div>
              <div className="text-sm font-semibold tabular-nums text-tinta">
                {t("calculadora.tiempoFormato", {
                  anios: resultado.antiguedadAnios,
                  meses: resultado.antiguedadMeses,
                  dias: resultado.antiguedadDias,
                })}
              </div>
            </div>

            <Button type="button" variant="outline" onClick={manejarImprimir}>
              <Printer className="size-4" />
              {t("calculadora.imprimir")}
            </Button>
          </div>
        </div>

        {/* Datos del solicitante / documento imprimible */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="calc-cedula">{t("calculadora.cedula")}</Label>
            <Input
              id="calc-cedula"
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              placeholder={t("empleadoForm.documentoPlaceholder")}
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="calc-nombre">{t("calculadora.nombreSolicitante")}</Label>
            <Input
              id="calc-nombre"
              value={nombreSolicitante}
              onChange={(e) => setNombreSolicitante(e.target.value)}
              placeholder={t("calculadora.nombreSolicitantePlaceholder")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="calc-empleador">{t("calculadora.empleador")}</Label>
            <Input
              id="calc-empleador"
              value={empleador}
              onChange={(e) => setEmpleador(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="calc-ingreso">{t("fechaIngreso")}</Label>
            <Input
              id="calc-ingreso"
              type="date"
              value={fechaIngreso}
              onChange={(e) => setFechaIngreso(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="calc-salida">{t("fechaSalida")}</Label>
            <Input
              id="calc-salida"
              type="date"
              value={fechaSalida}
              onChange={(e) => setFechaSalida(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="calc-rapido">{t("calculadora.salarioAutocompletar")}</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-tinta-3">
                  RD$
                </span>
                <Input
                  id="calc-rapido"
                  type="text"
                  inputMode="decimal"
                  value={salarioRapido}
                  onChange={(e) => setSalarioRapido(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="pl-11 text-right font-mono tabular-nums"
                  placeholder="0.00"
                />
              </div>
              <Button type="button" variant="outline" onClick={completarTodos}>
                <Sparkles className="size-4" />
                {t("calculadora.completar")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={limpiarTodos}
                title={t("calculadora.limpiar")}
                aria-label={t("calculadora.limpiar")}
              >
                <Eraser className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Cuerpo en 2 columnas: 12 salarios a la izquierda, liquidación e interruptores a la derecha */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Columna izquierda: 12 últimos salarios mensuales */}
        <div className="lg:col-span-7 rounded-xl border border-linea bg-card p-5 shadow-xs space-y-4">
          <div>
            <h4 className="text-sm font-semibold text-tinta">{t("calculadora.historialTitulo")}</h4>
            <p className="text-xs text-tinta-2">{t("calculadora.historialAyuda")}</p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-linea">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-linea bg-muted text-tinta-2 uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2 w-14 text-center">{t("calculadora.colMes")}</th>
                  <th className="px-3 py-2 text-right">{t("calculadora.colSalario")}</th>
                  <th className="px-3 py-2 text-right">{t("calculadora.colComisiones")}</th>
                  <th className="px-3 py-2 text-right">{t("calculadora.colTotal")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {filas.map((fila, idx) => {
                  const totalMes =
                    (Number(fila.salario) || 0) + (Number(fila.comisiones) || 0);
                  return (
                    <tr key={idx} className="hover:bg-surface-2/40">
                      <td className="px-3 py-1.5 text-center font-mono font-medium text-tinta-2">
                        {idx + 1}
                      </td>
                      <td className="px-2 py-1">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={fila.salario}
                          onChange={(e) => actualizarFila(idx, "salario", e.target.value)}
                          placeholder="0.00"
                          aria-label={`${t("calculadora.colSalario")} ${idx + 1}`}
                          className="h-8 text-right font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-1">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={fila.comisiones}
                          onChange={(e) => actualizarFila(idx, "comisiones", e.target.value)}
                          placeholder="0.00"
                          aria-label={`${t("calculadora.colComisiones")} ${idx + 1}`}
                          className="h-8 text-right font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono font-medium tabular-nums text-tinta">
                        {formatoRD(totalMes)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 3 cifras de promedio */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-linea bg-surface-2 p-3">
              <div className="text-[11px] text-tinta-2">{t("calculadora.sumatoriaSalarios")}</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-tinta">
                {formatoRD(resultado.sumatoriaSalarios)}
              </div>
            </div>
            <div className="rounded-lg border border-linea bg-surface-2 p-3">
              <div className="text-[11px] text-tinta-2">{t("calculadora.promedioMensual")}</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-tinta">
                {formatoRD(resultado.salarioPromedioMensual)}
              </div>
            </div>
            <div className="rounded-lg border border-linea bg-surface-2 p-3">
              <div className="text-[11px] text-tinta-2">{t("salarioDiario")}</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-tinta">
                {formatoRD(resultado.salarioDiario)}
              </div>
            </div>
          </div>
        </div>

        {/* Columna derecha: Switches interactivos + Sub-Total + Total a Recibir */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-linea bg-card p-5 shadow-xs space-y-4">
            <h4 className="text-sm font-semibold text-tinta">{t("calculadora.conceptosTitulo")}</h4>

            <div className="divide-y divide-linea">
              {/* Preaviso: si está activado ("Ha sido preavisado"), el monto es RD$ 0.00 */}
              <div className="flex items-start justify-between gap-3 py-3 first:pt-0">
                <div className="flex items-start gap-3">
                  <Interruptor
                    activo={haSidoPreavisado}
                    onCambio={setHaSidoPreavisado}
                    etiqueta={t("calculadora.preavisadoLabel")}
                  />
                  <div>
                    <div className="text-sm font-medium text-tinta">
                      {t("calculadora.preavisadoLabel")}
                    </div>
                    <div className="text-xs text-tinta-3">
                      {haSidoPreavisado
                        ? t("calculadora.preavisadoActivo")
                        : t("calculadora.preavisoBase", { dias: resultado.diasPreaviso })}
                    </div>
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-tinta">
                  {formatoRD(resultado.montoPreaviso)}
                </div>
              </div>

              {/* Auxilio de Cesantía */}
              <div className="flex items-start justify-between gap-3 py-3">
                <div className="flex items-start gap-3">
                  <Interruptor
                    activo={incluyeCesantia}
                    onCambio={setIncluyeCesantia}
                    etiqueta={t("cesantia")}
                  />
                  <div>
                    <div className="text-sm font-medium text-tinta">{t("cesantia")}</div>
                    <div className="text-xs text-tinta-3">
                      {t("calculadora.cesantiaBase", { dias: resultado.diasCesantia })}
                    </div>
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-tinta">
                  {formatoRD(resultado.montoCesantia)}
                </div>
              </div>

              {/* Vacaciones */}
              <div className="py-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Interruptor
                      activo={incluyeVacaciones}
                      onCambio={setIncluyeVacaciones}
                      etiqueta={t("vacaciones")}
                    />
                    <div>
                      <div className="text-sm font-medium text-tinta">{t("vacaciones")}</div>
                      <div className="text-xs text-tinta-3">
                        {t("calculadora.vacacionesBase", { dias: resultado.diasVacaciones })}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-tinta">
                    {formatoRD(resultado.montoVacaciones)}
                  </div>
                </div>

                {incluyeVacaciones && (
                  <div className="pl-14 flex items-center gap-2">
                    <Label htmlFor="calc-vac-dias" className="text-xs text-tinta-2 whitespace-nowrap">
                      {t("calculadora.diasVacaciones")}
                    </Label>
                    <Input
                      id="calc-vac-dias"
                      type="number"
                      min={0}
                      max={60}
                      value={vacacionesManual}
                      onChange={(e) => setVacacionesManual(e.target.value)}
                      placeholder={String(resultado.diasVacacionesSugeridos)}
                      className="h-7 w-20 text-right font-mono text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>

              {/* Salario de Navidad / Regalía Pascual */}
              <div className="flex items-start justify-between gap-3 py-3 last:pb-0">
                <div className="flex items-start gap-3">
                  <Interruptor
                    activo={incluyeRegalia}
                    onCambio={setIncluyeRegalia}
                    etiqueta={t("regalia")}
                  />
                  <div>
                    <div className="text-sm font-medium text-tinta">{t("regalia")}</div>
                    <div className="text-xs text-tinta-3">
                      {t("calculadora.regaliaBase", {
                        meses: resultado.mesesRegalia,
                        dias: resultado.diasRegalia,
                      })}
                    </div>
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-tinta">
                  {formatoRD(resultado.montoRegaliaPascual)}
                </div>
              </div>
            </div>
          </div>

          {/* Resumen de totales */}
          <div className="rounded-xl border border-linea bg-card p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-tinta-2">{t("calculadora.subTotal")}</span>
              <span className="font-mono font-semibold tabular-nums text-tinta">
                {formatoRD(resultado.subTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-tinta-2">{t("regalia")}</span>
              <span className="font-mono font-semibold tabular-nums text-tinta">
                {formatoRD(resultado.montoRegaliaPascual)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-linea pt-3">
              <span className="text-sm font-semibold text-marca-600">
                {t("calculadora.totalRecibir")}
              </span>
              <span className="font-mono text-xl font-bold tabular-nums text-marca-600">
                {formatoRD(resultado.totalLiquidacion)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
