"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FileSpreadsheet, Landmark, Loader2, RefreshCw, Wallet } from "lucide-react";

import { EmptyState } from "@/components/app/empty-state";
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
import { TablaLineasNomina } from "./tabla-lineas-nomina";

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
  puedeAprobar,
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
  puedeAprobar: boolean;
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
            <Badge variant="outline" className="border-linea bg-surface-2 text-tinta-2">
              {nominaActiva.periodo_tipo === "regalia_pascual"
                ? t("generacion.tipoPascual")
                : t("generacion.tipoNormal")}
            </Badge>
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
              puedeAprobar={puedeAprobar}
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
        <TablaLineasNomina lineas={nominaActiva.lineas} />
      )}
    </div>
  );
}
