"use client";

import { useTranslations } from "next-intl";

import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

/**
 * Medidor del consumo mensual de quien pregunta. Siempre muestra una barra
 * visual acorde al consumo respecto al límite mensual configurado para la
 * persona o su rol; si el límite fue levantado temporalmente, indica lo usado.
 */
export type ConsumoVisible = {
  usados: number;
  tope: number | null;
  aviso: boolean;
  porcentaje?: number | null;
  origenTope?: "usuario" | "rol" | "anulada" | "sin_tope";
};

export function MedidorConsumo({
  consumo,
  className,
}: {
  consumo: ConsumoVisible;
  className?: string;
}) {
  const t = useTranslations("widgetIA");
  const formato = new Intl.NumberFormat();
  const tieneTope = Boolean(consumo.tope && consumo.tope > 0);
  const porcentajeReal = tieneTope
    ? Math.max(0, consumo.porcentaje ?? Math.round((consumo.usados / (consumo.tope as number)) * 100))
    : 0;
  const porcentajeBarra = tieneTope ? Math.min(100, porcentajeReal) : 0;
  const agotada = Boolean(consumo.tope && consumo.usados >= consumo.tope);

  return (
    <div className={cn("border-linea bg-muted/30 border-b px-4 py-2", className)}>
      <div className="text-tinta-3 flex items-center justify-between gap-2 text-[11px]">
        <span className="truncate">{t("consumo.titulo")}</span>
        <span
          className={cn(
            "font-mono tabular-nums",
            (consumo.aviso || agotada) && "text-tinta font-semibold",
          )}
        >
          {tieneTope
            ? t("consumo.conTopePorcentaje", {
                usados: formato.format(consumo.usados),
                tope: formato.format(consumo.tope as number),
                pct: porcentajeReal,
              })
            : t("consumo.sinTope", { usados: formato.format(consumo.usados) })}
        </span>
      </div>

      <Progress
        value={porcentajeBarra}
        tono={consumo.aviso || agotada ? "tinta" : "acento"}
        aria-label={t("consumo.titulo")}
        className={cn("mt-1.5 h-1.5", !tieneTope && "opacity-60")}
      />

      {agotada ? (
        <p className="text-tinta mt-1 text-[11px] font-medium">{t("consumo.agotada")}</p>
      ) : (
        consumo.aviso && <p className="text-tinta mt-1 text-[11px]">{t("consumo.aviso")}</p>
      )}
    </div>
  );
}
