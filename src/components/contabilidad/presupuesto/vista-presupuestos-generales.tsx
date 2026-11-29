"use client";

import { useState } from "react";
import { Calendar, ChevronRight, FolderKanban, Loader2, Plus, Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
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
import { Link, useRouter } from "@/i18n/navigation";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { crearPresupuestoGeneralAction } from "@/server/contabilidad/presupuesto/acciones";
import type { PresupuestoGeneralResumen } from "@/server/contabilidad/presupuesto/consultas";

/**
 * Nivel 1 del módulo de Presupuesto: Presupuestos Generales (Título + Año).
 *
 * Inmutabilidad: una vez creado un Presupuesto General no se puede eliminar.
 */
export function VistaPresupuestosGenerales({
  generales,
  anioActual,
  puedeRegistrar,
}: {
  generales: readonly PresupuestoGeneralResumen[];
  anioActual: number;
  puedeRegistrar: boolean;
}) {
  const t = useTranslations("contab.presupuesto");
  const router = useRouter();
  const avisar = useToast();

  const [abierto, setAbierto] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [anio, setAnio] = useState(String(anioActual));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function abrirModal() {
    setTitulo("");
    setAnio(String(anioActual));
    setError(null);
    setAbierto(true);
  }

  async function manejarCrear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const anioNum = Math.trunc(Number(anio));
    if (titulo.trim().length < 2 || !Number.isFinite(anioNum) || anioNum < 2000 || anioNum > 2100) {
      setError(t("errores.datos_invalidos"));
      return;
    }

    setGuardando(true);
    try {
      const res = await crearPresupuestoGeneralAction({
        titulo: titulo.trim(),
        anio: anioNum,
      });
      if (!res.ok) {
        setError(t(`errores.${res.error}` as never));
        return;
      }
      setAbierto(false);
      avisar({ titulo: t("generalCreadoOk") });
      router.push(`/contabilidad/presupuesto/${res.id}`);
      router.refresh();
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("titulo")}
        subtitle={
          // En la raíz del módulo TituloPagina cambia el título por el nombre del
          // módulo, así que la ayuda va junto al subtítulo y no se pierde.
          <span className="inline-flex items-center gap-1">
            {t("subtitulo")}
            <TooltipAyuda texto={t("avisoInmutable")} etiqueta={t("masInformacion")} />
          </span>
        }
        primaryAction={
          puedeRegistrar ? (
            <Button type="button" variant="primary" size="md" onClick={abrirModal}>
              <Plus className="size-4" />
              {t("crearGeneral")}
            </Button>
          ) : undefined
        }
      />

      {generales.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={t("sinGeneralesTitulo")}
          description={t("sinGeneralesDesc")}
          readOnly={!puedeRegistrar}
          action={
            puedeRegistrar ? (
              <Button type="button" variant="primary" size="md" onClick={abrirModal}>
                <Plus className="size-4" />
                {t("crearGeneral")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {generales.map((g) => {
            const tieneGasto = Boolean(g.presupuestoGastoId);
            const tieneIngreso = Boolean(g.presupuestoIngresoId);
            return (
              <Link
                key={g.id}
                href={`/contabilidad/presupuesto/${g.id}`}
                className="group flex flex-col justify-between gap-4 rounded-card border border-linea bg-card p-5 shadow-card transition-colors hover:border-marca-400"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <Badge variant="neutra" className="font-mono text-xs tabular-nums">
                        <Calendar className="size-3" />
                        {g.anio}
                      </Badge>
                      <h2 className="truncate text-base font-semibold text-tinta group-hover:text-marca-700">
                        {g.titulo}
                      </h2>
                    </div>
                    <ChevronRight className="mt-1 size-4 shrink-0 text-tinta-3 transition-transform group-hover:translate-x-0.5 group-hover:text-marca-600" />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs text-tinta-2">
                      <span>{t("tipoGasto")}:</span>
                      <StatusBadge status={tieneGasto ? "activo" : "pendiente"} />
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs text-tinta-2">
                      <span>{t("tipoIngreso")}:</span>
                      <StatusBadge status={tieneIngreso ? "activo" : "pendiente"} />
                    </div>
                  </div>
                </div>

                <div className="border-t border-linea pt-3 text-xs text-tinta-3">
                  {t("creadoPorFecha", {
                    nombre: g.creadoPor,
                    fecha: fechaDdMmYyyy(g.creadoEn),
                  })}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Modal Crear Presupuesto General */}
      <Dialog
        open={abierto}
        onOpenChange={(open) => {
          if (!guardando) setAbierto(open);
        }}
      >
        <DialogContent className="md:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5">
              {t("modalCrearGeneralTitulo")}
              <TooltipAyuda
                texto={[t("modalCrearGeneralDesc"), t("avisoInmutable")]}
                etiqueta={t("masInformacion")}
              />
            </DialogTitle>
            {/* Radix exige una descripción; la explicación visible está en el tooltip. */}
            <DialogDescription className="sr-only">{t("modalCrearGeneralDesc")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={manejarCrear} className="space-y-4 pt-1 text-sm">
            <div className="space-y-1.5">
              <Label htmlFor="pg-titulo" className="text-xs font-medium text-tinta-2">
                {t("campoTitulo")}
                <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
              </Label>
              <Input
                id="pg-titulo"
                // Sin esto Radix enfoca el primer botón (el de ayuda) y el globo se abre solo.
                autoFocus
                required
                minLength={2}
                maxLength={160}
                placeholder={t("placeholderTitulo")}
                value={titulo}
                onChange={(e) => {
                  setTitulo(e.target.value);
                  setError(null);
                }}
                className="h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pg-anio" className="text-xs font-medium text-tinta-2">
                {t("campoAnio")}
                <span aria-hidden className="ml-0.5 text-status-danger-fg">*</span>
              </Label>
              <Input
                id="pg-anio"
                type="number"
                inputMode="numeric"
                required
                min={2000}
                max={2100}
                value={anio}
                onChange={(e) => {
                  setAnio(e.target.value);
                  setError(null);
                }}
                className="h-9 font-mono tabular-nums"
              />
            </div>

            {error && <AvisoError>{error}</AvisoError>}

            <DialogFooter className="gap-2 border-t border-linea pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={guardando}
                onClick={() => setAbierto(false)}
              >
                {t("cancelar")}
              </Button>
              <Button
                type="submit"
                disabled={guardando || titulo.trim().length < 2}
                cargando={guardando}
              >
                {guardando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {t("guardarGeneral")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
