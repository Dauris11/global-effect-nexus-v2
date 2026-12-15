"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Loader2,
  Pencil,
  PieChart,
  Plus,
  Power,
  Save,
  Search,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Badge } from "@/components/ui/badge";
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
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  actualizarTipoPresupuestoAction,
  alternarActivoTipoPresupuestoAction,
  crearTipoPresupuestoAction,
} from "@/server/contabilidad/presupuesto/acciones";
import type {
  CategoriaPresupuesto,
  CuentaAsignablePresupuesto,
  TipoPresupuestoConfig,
} from "@/server/contabilidad/presupuesto/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Pestaña «Presupuesto» dentro de Configuración Contable (Etapa #1):
 *   · Selector para alternar entre «Presupuesto de gasto» y «Presupuesto de ingreso».
 *   · Permite crear/editar tipos de presupuesto (áreas/rubros) y asignarles una o varias
 *     cuentas contables activas de detalle cuyo movimiento alimenta el ejecutado.
 */
export function SeccionPresupuestoConfig({
  tipos,
  cuentas,
  puedeEditar,
  categoriaInicial = "gasto",
}: {
  tipos: readonly TipoPresupuestoConfig[];
  cuentas: readonly CuentaAsignablePresupuesto[];
  puedeEditar: boolean;
  categoriaInicial?: CategoriaPresupuesto;
}) {
  const t = useTranslations("contab.config.presupuesto");
  const tp = useTranslations("contab.presupuesto");
  const router = useRouter();
  const avisar = useToast();

  const [categoria, setCategoria] = useState<CategoriaPresupuesto>(categoriaInicial);
  const [abiertoModal, setAbiertoModal] = useState(false);
  const [editando, setEditando] = useState<TipoPresupuestoConfig | null>(null);
  const [nombre, setNombre] = useState("");
  const [seleccionadas, setSeleccionadas] = useState<string[]>([]);
  const [busquedaCuenta, setBusquedaCuenta] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [cambiandoId, setCambiandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tiposFiltrados = useMemo(
    () => tipos.filter((item) => item.categoria === categoria),
    [tipos, categoria],
  );

  const cuentasDeCategoria = useMemo(
    () => cuentas.filter((c) => c.tipo === categoria),
    [cuentas, categoria],
  );

  const cuentasVisiblesModal = useMemo(() => {
    const q = busquedaCuenta.trim().toLowerCase();
    if (!q) return cuentasDeCategoria;
    return cuentasDeCategoria.filter(
      (c) =>
        c.codigo.toLowerCase().includes(q) || c.nombre.toLowerCase().includes(q),
    );
  }, [cuentasDeCategoria, busquedaCuenta]);

  const setSeleccionadasMap = useMemo(() => new Set(seleccionadas), [seleccionadas]);

  function abrirCrear() {
    setEditando(null);
    setNombre("");
    setSeleccionadas([]);
    setBusquedaCuenta("");
    setError(null);
    setAbiertoModal(true);
  }

  function abrirEditar(item: TipoPresupuestoConfig) {
    setEditando(item);
    setNombre(item.nombre);
    setSeleccionadas(item.cuentas.map((c) => c.id));
    setBusquedaCuenta("");
    setError(null);
    setAbiertoModal(true);
  }

  function alternarCuenta(id: string) {
    setError(null);
    setSeleccionadas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function manejarGuardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (nombre.trim().length < 2) {
      setError(tp("errores.datos_invalidos"));
      return;
    }
    if (seleccionadas.length === 0) {
      setError(tp("errores.sin_cuentas"));
      return;
    }

    setGuardando(true);
    try {
      const res = editando
        ? await actualizarTipoPresupuestoAction({
            id: editando.id,
            nombre: nombre.trim(),
            cuentaIds: seleccionadas,
          })
        : await crearTipoPresupuestoAction({
            categoria,
            nombre: nombre.trim(),
            cuentaIds: seleccionadas,
          });

      if (!res.ok) {
        setError(tp(`errores.${res.error}` as never));
        return;
      }

      setAbiertoModal(false);
      avisar({ titulo: editando ? t("tipoActualizadoOk") : t("tipoCreadoOk") });
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  async function manejarAlternarActivo(item: TipoPresupuestoConfig) {
    setCambiandoId(item.id);
    try {
      const res = await alternarActivoTipoPresupuestoAction({
        id: item.id,
        activo: !item.activo,
      });
      if (!res.ok) {
        avisar({ titulo: tp(`errores.${res.error}` as never) });
        return;
      }
      avisar({ titulo: item.activo ? t("tipoDesactivadoOk") : t("tipoActivadoOk") });
      router.refresh();
    } finally {
      setCambiandoId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Selector superior para alternar entre Presupuesto de gasto y Presupuesto de ingreso */}
      <div className="flex flex-col gap-3 rounded-card border border-linea bg-card p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label={t("selectorAria")}
            className="inline-flex rounded-control border border-linea bg-muted/40 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={categoria === "gasto"}
              onClick={() => setCategoria("gasto")}
              className={cn(
                "rounded-[6px] px-3.5 py-1.5 text-sm font-medium transition-colors",
                categoria === "gasto"
                  ? "bg-background text-tinta shadow-xs"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              {t("presupuestoGasto")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={categoria === "ingreso"}
              onClick={() => setCategoria("ingreso")}
              className={cn(
                "rounded-[6px] px-3.5 py-1.5 text-sm font-medium transition-colors",
                categoria === "ingreso"
                  ? "bg-background text-tinta shadow-xs"
                  : "text-tinta-2 hover:text-tinta",
              )}
            >
              {t("presupuestoIngreso")}
            </button>
          </div>
          <TooltipAyuda texto={t("reglaCalculo")} etiqueta={t("masInformacion")} />
        </div>

        {puedeEditar && (
          <Button type="button" variant="primary" size="md" onClick={abrirCrear}>
            <Plus className="size-4" />
            {t("agregarTipo")}
          </Button>
        )}
      </div>

      {/* Tabla de tipos configurados */}
      {tiposFiltrados.length === 0 ? (
        <EmptyState
          icon={PieChart}
          title={
            categoria === "gasto"
              ? t("vacioGastoTitulo")
              : t("vacioIngresoTitulo")
          }
          description={t("vacioDescripcion")}
          readOnly={!puedeEditar}
          action={
            puedeEditar ? (
              <Button type="button" variant="primary" size="md" onClick={abrirCrear}>
                <Plus className="size-4" />
                {t("agregarTipo")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-card border border-linea bg-card shadow-card">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-linea text-xs uppercase tracking-wider text-tinta-2">
              <tr>
                <th className="px-4 py-3 font-medium">{t("colArea")}</th>
                <th className="px-4 py-3 font-medium">{t("colCuentas")}</th>
                <th className="w-32 px-4 py-3 font-medium">{t("colEstado")}</th>
                {puedeEditar && (
                  <th className="w-40 px-4 py-3 text-right font-medium">
                    {t("colAcciones")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              <Paginado>{tiposFiltrados.map((item) => {
                const ocupado = cambiandoId === item.id;
                return (
                  <tr key={item.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3 font-semibold text-tinta">
                      {item.nombre}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.cuentas.map((c) => (
                          <Badge
                            key={c.id}
                            variant="neutra"
                            className="font-normal text-tinta"
                          >
                            <span className="font-mono text-xs text-tinta-2">
                              {c.codigo}
                            </span>
                            <span className="ml-1">{c.nombre}</span>
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.activo ? "activo" : "inactivo"} />
                    </td>
                    {puedeEditar && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => abrirEditar(item)}
                          >
                            <Pencil className="size-3.5" />
                            {t("editar")}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={ocupado}
                            aria-label={item.activo ? t("desactivar") : t("activar")}
                            title={item.activo ? t("desactivar") : t("activar")}
                            onClick={() => manejarAlternarActivo(item)}
                          >
                            {ocupado ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Power className="size-4" />
                            )}
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}</Paginado>
            </tbody>
          </table>
        </div>
      )}

      {/* Modal para crear / editar tipo de presupuesto y seleccionar sus cuentas contables */}
      <Dialog
        open={abiertoModal}
        onOpenChange={(open) => {
          if (!guardando) setAbiertoModal(open);
        }}
      >
        <DialogContent className="flex max-h-[88vh] flex-col overflow-hidden md:max-w-2xl">
          <DialogHeader className="shrink-0">
            <DialogTitle>
              {editando
                ? t("modalEditarTitulo")
                : categoria === "gasto"
                  ? t("modalCrearGastoTitulo")
                  : t("modalCrearIngresoTitulo")}
            </DialogTitle>
            {/* Radix exige una descripción; la explicación visible está junto a «Cuentas asignadas». */}
            <DialogDescription className="sr-only">{t("modalDescripcion")}</DialogDescription>
          </DialogHeader>

          <form
            onSubmit={manejarGuardar}
            className="flex min-h-0 flex-1 flex-col gap-4 pt-1 text-sm"
          >
            <div className="shrink-0 space-y-1.5">
              <Label htmlFor="pt-nombre" className="text-xs font-medium text-tinta-2">
                {t("nombreArea")}
                <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
              </Label>
              <Input
                id="pt-nombre"
                required
                minLength={2}
                maxLength={120}
                placeholder={t("nombrePlaceholder")}
                value={nombre}
                onChange={(e) => {
                  setNombre(e.target.value);
                  setError(null);
                }}
                className=""
              />
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1">
                  <Label htmlFor="pt-buscar-cta" className="text-xs font-medium text-tinta-2">
                    {t("cuentasAsignadas")}
                    <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
                  </Label>
                  <TooltipAyuda texto={t("modalDescripcion")} etiqueta={t("masInformacion")} />
                </span>
                <span className="font-mono text-xs text-marca-700 tabular-nums">
                  {t("cuentasSeleccionadasCount", {
                    n: String(seleccionadas.length),
                  })}
                </span>
              </div>

              <div className="relative shrink-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-3" />
                <Input
                  id="pt-buscar-cta"
                  type="search"
                  placeholder={t("buscarCuentaPlaceholder")}
                  value={busquedaCuenta}
                  onChange={(e) => setBusquedaCuenta(e.target.value)}
                  className="pl-9 text-sm"
                />
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto rounded-control border border-linea divide-y divide-linea">
                {cuentasVisiblesModal.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-tinta-3">
                    {t("sinCuentasCoincidentes")}
                  </p>
                ) : (
                  cuentasVisiblesModal.map((c) => {
                    const marcada = setSeleccionadasMap.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => alternarCuenta(c.id)}
                        className={cn(
                          "flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40",
                          marcada && "bg-marca-50/70",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
                            marcada
                              ? "border-marca-600 bg-marca-600 text-background"
                              : "border-linea-fuerte bg-background",
                          )}
                        >
                          {marcada && <Check className="size-3" />}
                        </span>
                        <span className="font-mono text-xs font-medium text-tinta-2">
                          {c.codigo}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-tinta">
                          {c.nombre}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {error && (
              <div className="shrink-0">
                <AvisoError>{error}</AvisoError>
              </div>
            )}

            <DialogFooter className="shrink-0 gap-2 border-t border-linea pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={guardando}
                onClick={() => setAbiertoModal(false)}
              >
                {t("cancelar")}
              </Button>
              <Button
                type="submit"
                disabled={guardando || nombre.trim().length < 2 || seleccionadas.length === 0}
                cargando={guardando}
              >
                {guardando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {t("guardar")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
