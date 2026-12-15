import { CalendarRange, ChevronRight } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { Link } from "@/i18n/navigation";
import type { PeriodoHistorico } from "@/server/academico/historial-periodos";

import { Paginado } from "@/components/app/paginado";
/**
 * Todos los períodos con notas —de la carrera y de 360— del más reciente al más
 * antiguo; cada uno abre la hoja con sus estudiantes y sus notas.
 */
export function HistorialPeriodos({ periodos }: { periodos: readonly PeriodoHistorico[] }) {
  const t = useTranslations("historialNotas");

  return (
    <section className="space-y-3">
      <h2 className="text-section font-semibold">{t("periods.historyTitle")}</h2>

      {periodos.length === 0 ? (
        <EmptyState readOnly icon={CalendarRange} title={t("periods.historyEmpty")} />
      ) : (
        <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
          <Paginado como="item">{periodos.map((p) => (
            <li key={p.clave}>
              <Link
                href={`/academico/periodos/${encodeURIComponent(p.clave)}`}
                aria-label={t("periods.open", { period: p.clave })}
                className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-muted"
              >
                <span className="min-w-24 font-semibold">{p.clave}</span>
                {p.estado && <StatusBadge status={p.estado} />}
                <span className="text-meta text-tinta-2">
                  {t("origin.universidad")}: {t("periods.students", { count: p.estudiantesUniversidad })}
                </span>
                <span className="text-meta text-tinta-2">
                  {t("origin.g360")}: {t("periods.students", { count: p.estudiantes360 })}
                </span>
                <span className="text-meta ml-auto text-tinta-3">{t("periods.grades", { count: p.notas })}</span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-tinta-3" />
              </Link>
            </li>
          ))}</Paginado>
        </ul>
      )}
    </section>
  );
}
