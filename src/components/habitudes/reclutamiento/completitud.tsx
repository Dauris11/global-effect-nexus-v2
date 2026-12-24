import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/**
 * «8/12» con su barra: cuántos datos clave del futuro expediente ya están. Es medida, no
 * estado, por eso va en marca y grises y no con los colores de estado.
 */
export function IndicadorCompletitud({ llenos, total, className }: { llenos: number; total: number; className?: string }) {
  const t = useTranslations("habitudes.recruitment");
  const porcentaje = total > 0 ? Math.round((llenos / total) * 100) : 0;

  return (
    <span className={cn("inline-flex items-center gap-2", className)} title={t("completenessAria", { filled: llenos, total })}>
      <span
        role="meter"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={llenos}
        aria-label={t("completenessAria", { filled: llenos, total })}
        className="h-1.5 w-16 overflow-hidden xl:w-10 2xl:w-16 rounded-full bg-muted"
      >
        <span className="block h-full rounded-full bg-marca-500 print:bg-tinta" style={{ width: `${porcentaje}%` }} />
      </span>
      <span className="text-meta font-semibold text-tinta tabular-nums">{t("completeness", { filled: llenos, total })}</span>
    </span>
  );
}
