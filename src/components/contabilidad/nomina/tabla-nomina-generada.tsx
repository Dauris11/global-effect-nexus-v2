"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { FileSpreadsheet, Landmark, Loader2, RefreshCw, Wallet } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { BotonAsiento } from "@/components/contabilidad/asiento/boton-asiento";
import { Badge } from "@/components/ui/badge";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { previsualizarAsientoNominaAccion } from "@/server/contabilidad/nomina/acciones";
import type { NominaDetallada, NominaResumen } from "@/server/contabilidad/nomina/consultas";

import { DialogoDetalleNomina } from "./dialogo-detalle-nomina";

export type BancoOrigenNomina = {
  id: string;
  nombre: string;
  moneda: string;
  cuentaContableId: string;
  cuentaCodigo: string;
  cuentaNombre: string;
};

export type CajaOrigenNomina = {
  id: string;
  codigo: string;
  nombre: string;
  moneda: string;
  cuentaContableId: string;
  cuentaCodigo: string;
  cuentaNombre: string;
};

function formatoMonto(valor: number): string {
  return `RD$ ${valor.toLocaleString("es-DO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Tabla detallada de la nómina generada (Etapa #3) con las 11 columnas exactas,
 * fila de totales al pie (con conteo de empleados al pie de "Nombres"),
 * selector de origen de fondos (Banco o Caja) y botones alineados.
 */
export function TablaNominaGenerada({
  nominas,
  nominaActiva,
  bancos,
  cajas,
  cuentasBanco,
  puedeGestionarNomina,
  cargandoDetalle,
  actualizando,
  aviso,
  onSeleccionarNomina,
  onActualizarNomina,
  accionVacio,
}: {
  nominas: NominaResumen[];
  nominaActiva: NominaDetallada | null;
  bancos: BancoOrigenNomina[];
  cajas: CajaOrigenNomina[];
  cuentasBanco: Array<{ id: string; codigo: string; nombre: string }>;
  puedeGestionarNomina: boolean;
  cargandoDetalle: boolean;
  actualizando: boolean;
  aviso: { tipo: "ok" | "error"; texto: string } | null;
  onSeleccionarNomina: (nominaId: string) => void;
  onActualizarNomina: (nominaId: string) => void;
  accionVacio?: React.ReactNode;
}) {
  const t = useTranslations("contab.nomina");
  const tMeses = useTranslations("contab.presupuesto.meses");

  // Selector de origen de fondos (Banco o Caja)
  const [modalFondosAbierto, setModalFondosAbierto] = useState(false);
  const [tipoOrigen, setTipoOrigen] = useState<"banco" | "caja">(
    bancos.length > 0 ? "banco" : "caja",
  );
  const [bancoSeleccionadoId, setBancoSeleccionadoId] = useState(bancos[0]?.id ?? "");
  const [cajaSeleccionadaId, setCajaSeleccionadaId] = useState(cajas[0]?.id ?? "");

  const bancoActivo = bancos.find((b) => b.id === bancoSeleccionadoId) ?? bancos[0] ?? null;
  const cajaActiva = cajas.find((c) => c.id === cajaSeleccionadaId) ?? cajas[0] ?? null;

  const cuentaOrigenContableId =
    tipoOrigen === "banco"
      ? bancoActivo?.cuentaContableId ?? null
      : cajaActiva?.cuentaContableId ?? null;

  const etiquetaOrigen =
    tipoOrigen === "banco"
      ? bancoActivo
        ? `${t("generacion.origenBanco")}: ${bancoActivo.nombre}`
        : t("generacion.origenFondos")
      : cajaActiva
      ? `${t("generacion.origenCaja")}: ${cajaActiva.nombre}`
      : t("generacion.origenFondos");

  const totales = useMemo(() => {
    const lineas = nominaActiva?.lineas ?? [];
    return lineas.reduce(
      (acc, l) => ({
        salario_base: acc.salario_base + l.salario_base,
        deduccion_sfs: acc.deduccion_sfs + l.deduccion_sfs,
        deduccion_afp: acc.deduccion_afp + l.deduccion_afp,
        deduccion_isr: acc.deduccion_isr + l.deduccion_isr,
        aporte_sfs_patronal: acc.aporte_sfs_patronal + l.aporte_sfs_patronal,
        aporte_afp_patronal: acc.aporte_afp_patronal + l.aporte_afp_patronal,
        aporte_srl_patronal: acc.aporte_srl_patronal + l.aporte_srl_patronal,
        aporte_infotep_patronal: acc.aporte_infotep_patronal + l.aporte_infotep_patronal,
      }),
      {
        salario_base: 0,
        deduccion_sfs: 0,
        deduccion_afp: 0,
        deduccion_isr: 0,
        aporte_sfs_patronal: 0,
        aporte_afp_patronal: 0,
        aporte_srl_patronal: 0,
        aporte_infotep_patronal: 0,
      },
    );
  }, [nominaActiva]);

  if (nominas.length === 0) {
    return (
      <EmptyState
        icon={FileSpreadsheet}
        title={t("sinNominas")}
        description={t("generacion.vacioDescripcion")}
        action={accionVacio}
      />
    );
  }

  return (
    <div className="space-y-4">
      {aviso && (
        <div
          role={aviso.tipo === "error" ? "alert" : "status"}
          className={
            aviso.tipo === "error"
              ? "rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-sm text-status-danger-fg"
              : "rounded-lg border border-status-success-border bg-status-success-bg px-3 py-2 text-sm text-status-success-fg"
          }
        >
          {aviso.texto}
        </div>
      )}

      {/* Cabecera de la nómina seleccionada + botones alineados */}
      <div className="flex flex-col gap-3 rounded-xl border border-linea bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[260px]">
            <Select
              value={nominaActiva?.id ?? nominas[0]?.id ?? ""}
              onValueChange={onSeleccionarNomina}
              disabled={cargandoDetalle || actualizando}
            >
              <SelectTrigger aria-label={t("generacion.seleccionarCorrida")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {nominas.map((n) => (
                  <SelectItem key={n.id} value={n.id}>
                    {n.codigo} · {tMeses(String(n.mes))} {n.anio} (
                    {n.periodo_tipo === "regalia_pascual"
                      ? t("generacion.tipoPascual")
                      : t("generacion.tipoNormal")}
                    )
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {nominaActiva && (
            <>
              <Badge variant="outline" className="border-linea bg-surface-2 text-tinta-2">
                {nominaActiva.periodo_tipo === "regalia_pascual"
                  ? t("generacion.tipoPascual")
                  : t("generacion.tipoNormal")}
              </Badge>
              {nominaActiva.estado !== "borrador" && (
                <StatusBadge
                  status={
                    nominaActiva.estado === "pagada"
                      ? "pagado"
                      : nominaActiva.estado === "aprobada"
                      ? "aprobado"
                      : "anulado"
                  }
                  label={nominaActiva.estado}
                />
              )}
            </>
          )}
        </div>

        {nominaActiva && puedeGestionarNomina && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 whitespace-nowrap"
              onClick={() => onActualizarNomina(nominaActiva.id)}
              disabled={actualizando || cargandoDetalle || nominaActiva.estado !== "borrador"}
              title={
                nominaActiva.estado !== "borrador"
                  ? t("generacion.errores.nomina_no_editable")
                  : t("generacion.actualizarAyuda")
              }
            >
              <RefreshCw className={`size-4 ${actualizando ? "animate-spin" : ""}`} />
              {t("generacion.botonActualizar")}
            </Button>

            {/* Botón de selección de origen de fondos (Banco o Caja) al lado de Actualizar */}
            <Dialog open={modalFondosAbierto} onOpenChange={setModalFondosAbierto}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 whitespace-nowrap"
                >
                  {tipoOrigen === "banco" ? (
                    <Landmark className="size-4" />
                  ) : (
                    <Wallet className="size-4" />
                  )}
                  {etiquetaOrigen}
                </Button>
              </DialogTrigger>
              <DialogContent className="md:max-w-md">
                <DialogHeader>
                  <DialogTitle>{t("generacion.origenFondosTitulo")}</DialogTitle>
                  <DialogDescription>{t("generacion.origenFondosDescripcion")}</DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>{t("generacion.tipoOrigen")}</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant={tipoOrigen === "banco" ? "default" : "outline"}
                        className="w-full"
                        onClick={() => setTipoOrigen("banco")}
                      >
                        <Landmark className="size-4" />
                        {t("generacion.origenBanco")}
                      </Button>
                      <Button
                        type="button"
                        variant={tipoOrigen === "caja" ? "default" : "outline"}
                        className="w-full"
                        onClick={() => setTipoOrigen("caja")}
                      >
                        <Wallet className="size-4" />
                        {t("generacion.origenCaja")}
                      </Button>
                    </div>
                  </div>

                  {tipoOrigen === "banco" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="nom-sel-banco">{t("generacion.seleccionarBanco")}</Label>
                      {bancos.length === 0 ? (
                        <p className="text-xs text-tinta-2">{t("generacion.sinBancosActivos")}</p>
                      ) : (
                        <Select
                          value={bancoActivo?.id ?? ""}
                          onValueChange={setBancoSeleccionadoId}
                        >
                          <SelectTrigger id="nom-sel-banco" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {bancos.map((b) => (
                              <SelectItem key={b.id} value={b.id}>
                                {b.nombre} ({b.moneda}) · {b.cuentaCodigo}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="nom-sel-caja">{t("generacion.seleccionarCaja")}</Label>
                      {cajas.length === 0 ? (
                        <p className="text-xs text-tinta-2">{t("generacion.sinCajasActivas")}</p>
                      ) : (
                        <Select value={cajaActiva?.id ?? ""} onValueChange={setCajaSeleccionadaId}>
                          <SelectTrigger id="nom-sel-caja" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {cajas.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.nombre} ({c.moneda}) · {c.cuentaCodigo}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button type="button" onClick={() => setModalFondosAbierto(false)}>
                    {t("generacion.aplicarOrigen")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <BotonAsiento
              etiqueta={t("generacion.verAsientoContable")}
              className="h-9 whitespace-nowrap"
              cargar={() =>
                previsualizarAsientoNominaAccion(nominaActiva.id, cuentaOrigenContableId)
              }
            />

            <DialogoDetalleNomina
              nominaId={nominaActiva.id}
              codigo={nominaActiva.codigo}
              cuentasBanco={cuentasBanco}
              cuentaOrigenInicialId={cuentaOrigenContableId}
            />
          </div>
        )}
      </div>

      {/* Tabla detallada con las 11 columnas exactas */}
      {cargandoDetalle ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-linea bg-card py-12 text-sm text-tinta-2">
          <Loader2 className="size-4 animate-spin" />
          {t("generacion.cargandoDetalle")}
        </div>
      ) : !nominaActiva ? (
        <div className="rounded-xl border border-linea bg-card p-8 text-center text-sm text-tinta-2">
          {t("generacion.sinPermisoDetalle")}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-linea bg-card shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-linea bg-muted text-xs font-semibold text-tinta-2">
              <tr>
                <th className="whitespace-nowrap px-3 py-3">{t("generacion.colIdEmpleado")}</th>
                <th className="whitespace-nowrap px-3 py-3">{t("generacion.colNombres")}</th>
                <th className="whitespace-nowrap px-3 py-3">{t("generacion.colApellidos")}</th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colSalarioBase")}
                </th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colSfsEmpleado")}
                </th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colAfpEmpleado")}
                </th>
                <th className="whitespace-nowrap px-3 py-3 text-right">{t("generacion.colIsr")}</th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colSfsEmpleador")}
                </th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colAfpEmpleador")}
                </th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colRlEmpleador")}
                </th>
                <th className="whitespace-nowrap px-3 py-3 text-right">
                  {t("generacion.colInfotep")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {nominaActiva.lineas.map((l) => (
                <tr key={l.id} className="hover:bg-surface-2/50">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-medium text-tinta">
                    {l.codigo_empleado}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-tinta">{l.nombres}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-tinta">{l.apellidos}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta">
                    {formatoMonto(l.salario_base)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.deduccion_sfs)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.deduccion_afp)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.deduccion_isr)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.aporte_sfs_patronal)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.aporte_afp_patronal)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.aporte_srl_patronal)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-tinta-2">
                    {formatoMonto(l.aporte_infotep_patronal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-linea bg-surface-2 font-semibold text-tinta">
              <tr>
                <td className="px-3 py-3 text-xs uppercase tracking-wider text-tinta-2">
                  {t("generacion.totales")}
                </td>
                <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-tinta">
                  {nominaActiva.lineas.length}
                </td>
                <td className="px-3 py-3" />
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.salario_base)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.deduccion_sfs)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.deduccion_afp)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.deduccion_isr)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.aporte_sfs_patronal)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.aporte_afp_patronal)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.aporte_srl_patronal)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatoMonto(totales.aporte_infotep_patronal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
