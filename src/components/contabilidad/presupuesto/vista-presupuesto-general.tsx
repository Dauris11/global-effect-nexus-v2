"use client";

import { useState } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Plus,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { crearPresupuestoEspecificoAction } from "@/server/contabilidad/presupuesto/acciones";
import type {
  CategoriaPresupuesto,
  PresupuestoGeneralResumen,
} from "@/server/contabilidad/presupuesto/consultas";

/**
 * Nivel 2 del módulo de Presupuesto: dentro de un Presupuesto General (Título + Año).
 *
 * Permite crear como máximo DOS presupuestos: uno de «Gasto» y uno de «Ingreso».
 * Una vez creados, son inmutables (no se pueden eliminar).
 */
export function VistaPresupuestoGeneral({
  general,
  puedeRegistrar,
}: {
  general: PresupuestoGeneralResumen;
  puedeRegistrar: boolean;
}) {
  const t = useTranslations("contab.presupuesto");
  const router = useRouter();
  const avisar = useToast();

  const [creandoTipo, setCreandoTipo] = useState<CategoriaPresupuesto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tieneGasto = Boolean(general.presupuestoGastoId);
  const tieneIngreso = Boolean(general.presupuestoIngresoId);

  async function manejarCrear(tipo: CategoriaPresupuesto) {
    setError(null);
    setCreandoTipo(tipo);
    try {
      const res = await crearPresupuestoEspecificoAction({
        presupuestoGeneralId: general.id,
        tipo,
      });
      if (!res.ok) {
        setError(t(`errores.${res.error}` as never));
        return;
      }
      avisar({
        titulo: tipo === "gasto" ? t("gastoCreadoOk") : t("ingresoCreadoOk"),
      });
      if (tipo === "gasto") {
        router.push(`/contabilidad/presupuesto/${general.id}/gasto`);
      }
      router.refresh();
    } finally {
      setCreandoTipo(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-tinta-2">
          <Link href="/contabilidad/presupuesto">
            <ChevronLeft className="size-4" />
            {t("volverGenerales")}
          </Link>
        </Button>

        <PageHeader
          title={general.titulo}
          subtitle={t("generalSubtitulo", { anio: String(general.anio) })}
          secondaryActions={
            <Badge variant="neutra" className="font-mono text-xs tabular-nums">
              <Calendar className="size-3.5" />
              {general.anio}
            </Badge>
          }
        />
      </div>

      {/* Aviso de límite (máximo 1 Gasto y 1 Ingreso) e inmutabilidad */}
      <div className="flex items-start gap-2.5 rounded-control border border-linea bg-muted/30 px-4 py-3 text-xs text-tinta-2">
        <Lock className="mt-0.5 size-4 shrink-0 text-tinta-3" />
        <span>{t("reglaMaximoDos")}</span>
      </div>

      {error && <AvisoError>{error}</AvisoError>}

      {/* Dos presupuestos permitidos por Presupuesto General: Gasto e Ingreso */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Tarjeta 1: Presupuesto de gasto */}
        <section className="flex flex-col justify-between gap-5 rounded-card border border-linea bg-card p-6 shadow-card">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-control bg-marca-50 text-marca-700">
                  <ArrowUpCircle className="size-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-tinta">
                    {t("presupuestoGasto")}
                  </h2>
                  <p className="text-xs text-tinta-2">{t("presupuestoGastoDesc")}</p>
                </div>
              </div>
              <StatusBadge status={tieneGasto ? "activo" : "pendiente"} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-tinta-3">
              <Lock className="size-3.5" />
              {t("noEliminable")}
            </span>

            {tieneGasto ? (
              <Button asChild variant="primary" size="md">
                <Link href={`/contabilidad/presupuesto/${general.id}/gasto`}>
                  {t("abrirPresupuestoGasto")}
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            ) : (
              puedeRegistrar && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={creandoTipo !== null}
                  cargando={creandoTipo === "gasto"}
                  onClick={() => manejarCrear("gasto")}
                >
                  {creandoTipo === "gasto" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  {t("crearPresupuestoGasto")}
                </Button>
              )
            )}
          </div>
        </section>

        {/* Tarjeta 2: Presupuesto de ingreso */}
        <section className="flex flex-col justify-between gap-5 rounded-card border border-linea bg-card p-6 shadow-card">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-control bg-muted text-tinta-2">
                  <ArrowDownCircle className="size-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-tinta">
                    {t("presupuestoIngreso")}
                  </h2>
                  <p className="text-xs text-tinta-2">{t("presupuestoIngresoDesc")}</p>
                </div>
              </div>
              <StatusBadge status={tieneIngreso ? "activo" : "pendiente"} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-tinta-3">
              <Lock className="size-3.5" />
              {t("noEliminable")}
            </span>

            {tieneIngreso ? (
              <Badge variant="neutra" className="text-xs">
                {t("ingresoEtapaProxima")}
              </Badge>
            ) : (
              puedeRegistrar && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={creandoTipo !== null}
                  cargando={creandoTipo === "ingreso"}
                  onClick={() => manejarCrear("ingreso")}
                >
                  {creandoTipo === "ingreso" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  {t("crearPresupuestoIngreso")}
                </Button>
              )
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
