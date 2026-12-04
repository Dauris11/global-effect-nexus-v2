"use client";

import { useState } from "react";
import { ChevronDown } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/**
 * Contenedor desplegable reutilizable para las secciones académicas del
 * expediente: muestra título, resumen de indicadores y botones de acción rápida
 * en la cabecera sin anidar elementos interactivos dentro del disparador.
 */
export function SeccionDesplegable({
  titulo,
  icono: Icono,
  resumen,
  acciones,
  abiertoInicial = false,
  abierto: abiertoControlado,
  onCambioAbierto,
  children,
}: {
  titulo: string;
  icono?: React.ComponentType<{ className?: string }>;
  resumen?: React.ReactNode;
  acciones?: React.ReactNode;
  abiertoInicial?: boolean;
  abierto?: boolean;
  onCambioAbierto?: (abierto: boolean) => void;
  children: React.ReactNode;
}) {
  const t = useTranslations("records.v2.academic");
  const [abiertoInterno, setAbiertoInterno] = useState(abiertoInicial);
  const abierto = abiertoControlado ?? abiertoInterno;

  const alternar = () => {
    const siguiente = !abierto;

    if (abiertoControlado === undefined) setAbiertoInterno(siguiente);
    onCambioAbierto?.(siguiente);
  };

  return (
    <section className="overflow-hidden rounded-card border border-linea bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <button
          type="button"
          onClick={alternar}
          aria-expanded={abierto}
          title={abierto ? t("toggleHide") : t("toggleShow")}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-control py-1 text-left transition-colors hover:text-marca-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ChevronDown
            aria-hidden
            className={cn("size-4 shrink-0 text-tinta-3 transition-transform duration-200", abierto && "rotate-180")}
          />
          {Icono && <Icono aria-hidden className="size-4 shrink-0 text-marca-700" />}
          <div className="min-w-0 flex-1">
            <h2 className="texto-titulo-seccion truncate">{titulo}</h2>
            {resumen && <div className="mt-1 flex flex-wrap items-center gap-2">{resumen}</div>}
          </div>
        </button>

        {acciones && <div className="flex shrink-0 flex-wrap items-center gap-2">{acciones}</div>}
      </div>

      {abierto && <div className="space-y-5 border-t border-linea p-4 sm:p-5">{children}</div>}
    </section>
  );
}
