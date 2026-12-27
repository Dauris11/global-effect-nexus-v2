import { CheckCircle2, TriangleAlert } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

/** El promedio junto al mínimo de la Fundación, con icono y palabras: se entiende también en grises. */
export function PromedioMinimo({ promedio, minimo }: { promedio: number; minimo: number }) {
  const t = useTranslations("precalificacion.promedio");
  const cumple = promedio >= minimo;
  const Icono = cumple ? CheckCircle2 : TriangleAlert;

  return (
    <p className="text-body flex flex-wrap items-center gap-x-1.5 text-tinta-2">
      <Icono aria-hidden className={cumple ? "size-4 shrink-0 text-status-success" : "size-4 shrink-0 text-status-warning"} />
      <strong className="font-semibold tabular-nums text-tinta">{promedio.toFixed(2)}</strong>
      {t(cumple ? "cumple" : "debajo", { minimo })}
    </p>
  );
}
