"use client";

import { useState } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { useToast } from "@/components/app/toaster";
import { AvisoError } from "@/components/contabilidad/comun";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { Link, useRouter } from "@/i18n/navigation";
import type { CategoriaPresupuesto } from "@/lib/contabilidad/presupuesto";
import { cn } from "@/lib/utils";
import { crearPresupuestoEspecificoAction } from "@/server/contabilidad/presupuesto/acciones";
import type { PresupuestoGeneralResumen } from "@/server/contabilidad/presupuesto/consultas";

/**
 * Nivel 2 del módulo de Presupuesto: dentro de un Presupuesto General (Título + Año)
 * caben como máximo dos presupuestos, uno de gasto y uno de ingreso, que una vez
 * creados no se eliminan (lo impide un trigger en la base, no solo esta pantalla).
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
      router.push(`/contabilidad/presupuesto/${general.id}/${tipo}`);
      router.refresh();
    } finally {
      setCreandoTipo(null);
    }
  }

  const tarjetas: {
    categoria: CategoriaPresupuesto;
    existe: boolean;
    titulo: string;
    ayuda: string;
    abrir: string;
    crear: string;
    Icono: typeof ArrowUpCircle;
  }[] = [
    {
      categoria: "gasto",
      existe: Boolean(general.presupuestoGastoId),
      titulo: t("presupuestoGasto"),
      ayuda: t("presupuestoGastoDesc"),
      abrir: t("abrirPresupuestoGasto"),
      crear: t("crearPresupuestoGasto"),
      Icono: ArrowUpCircle,
    },
    {
      categoria: "ingreso",
      existe: Boolean(general.presupuestoIngresoId),
      titulo: t("presupuestoIngreso"),
      ayuda: t("presupuestoIngresoDesc"),
      abrir: t("abrirPresupuestoIngreso"),
      crear: t("crearPresupuestoIngreso"),
      Icono: ArrowDownCircle,
    },
  ];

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
          title={
            <span className="inline-flex items-center gap-1.5">
              {general.titulo}
              <TooltipAyuda texto={t("reglaMaximoDos")} etiqueta={t("masInformacion")} />
            </span>
          }
          subtitle={t("generalSubtitulo", { anio: String(general.anio) })}
          secondaryActions={
            <Badge variant="neutra" className="font-mono text-xs tabular-nums">
              <Calendar className="size-3.5" />
              {general.anio}
            </Badge>
          }
        />
      </div>

      {error && <AvisoError>{error}</AvisoError>}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {tarjetas.map(({ categoria, existe, titulo, ayuda, abrir, crear, Icono }) => (
          <section
            key={categoria}
            className="flex flex-col justify-between gap-5 rounded-card border border-linea bg-card p-6 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-control",
                    categoria === "gasto"
                      ? "bg-marca-50 text-marca-700"
                      : "bg-muted text-tinta-2",
                  )}
                >
                  <Icono className="size-5" />
                </span>
                <h2 className="inline-flex items-center gap-1 text-base font-semibold text-tinta">
                  {titulo}
                  <TooltipAyuda
                    texto={[ayuda, t("noEliminable")]}
                    etiqueta={t("masInformacion")}
                  />
                </h2>
              </div>
              <StatusBadge status={existe ? "activo" : "pendiente"} />
            </div>

            <div className="flex justify-end border-t border-linea pt-4">
              {existe ? (
                <Button
                  asChild
                  variant={categoria === "gasto" ? "primary" : "outline"}
                  size="md"
                >
                  <Link href={`/contabilidad/presupuesto/${general.id}/${categoria}`}>
                    {abrir}
                    <ChevronRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                puedeRegistrar && (
                  <Button
                    type="button"
                    variant={categoria === "gasto" ? "primary" : "outline"}
                    size="md"
                    disabled={creandoTipo !== null}
                    cargando={creandoTipo === categoria}
                    onClick={() => manejarCrear(categoria)}
                  >
                    {creandoTipo === categoria ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    {crear}
                  </Button>
                )
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
