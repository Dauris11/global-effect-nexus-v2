import { GraduationCap, History, Sparkles } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { resumenDePeriodo, type MateriaDelHistorial, type PeriodoDelHistorial } from "@/lib/historial-academico";

import { Paginado } from "@/components/app/paginado";
import { textoIndice } from "@/lib/indice-academico";
/**
 * Historial de todas las materias del estudiante, período por período, de la
 * carrera y de Global Effect 360 juntas. Lo comparten el portal del estudiante y
 * el expediente, para que los dos enseñen lo mismo con la misma forma.
 *
 * Sin hooks de cliente: se pinta en el servidor en las dos pantallas.
 */
export function HistorialAcademico({ periodos }: { periodos: readonly PeriodoDelHistorial[] }) {
  const t = useTranslations("historialNotas");

  if (periodos.length === 0) return <EmptyState readOnly icon={History} title={t("history.empty")} />;

  return (
    <div className="space-y-5">
      {periodos.map((p) => {
        const r = resumenDePeriodo(p.materias);

        return (
          <section key={p.clave} className="space-y-2 rounded-card border border-linea bg-card p-4 break-inside-avoid">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-section font-semibold">{p.clave}</h3>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutra">{t("history.subjects", { count: r.materias })}</Badge>
                <Badge variant="neutra">{t("history.passed", { count: r.aprobadas })}</Badge>
                {p.indice !== null && <Badge variant="marca">{t("history.termIndex", { value: textoIndice(p.indice) })}</Badge>}
                {r.promedioCarrera !== null && <Badge variant="neutra">{t("history.average", { value: r.promedioCarrera.toFixed(1) })}</Badge>}
                {r.promedio360 !== null && <Badge variant="neutra">{t("history.average360", { value: r.promedio360.toFixed(1) })}</Badge>}
              </div>
            </header>

            {/* Tabla en ≥ md; en el móvil, una fila apilada por materia. */}
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b border-linea text-left text-xs text-tinta-3">
                  <th className="py-2 font-medium">{t("columns.subject")}</th>
                  <th className="w-36 py-2 font-medium">{t("columns.program")}</th>
                  <th className="w-20 py-2 text-right font-medium">{t("columns.credits")}</th>
                  <th className="w-20 py-2 text-right font-medium">{t("columns.grade")}</th>
                  <th className="w-16 py-2 text-center font-medium">{t("columns.letter")}</th>
                  <th className="w-32 py-2 font-medium">{t("columns.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                <Paginado>{p.materias.map((m) => (
                  <tr key={`${m.origen}-${m.id}`}>
                    <td className="py-2 pr-2">
                      <span className="font-medium">{m.nombre}</span>
                      {m.codigo && <span className="ml-2 font-mono text-xs text-tinta-3">{m.codigo}</span>}
                    </td>
                    <td className="py-2"><Origen m={m} /></td>
                    <td className="py-2 text-right tabular-nums">{m.creditos ?? "—"}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{m.nota === null ? "—" : m.nota.toFixed(1)}</td>
                    <td className="py-2 text-center">{m.letra ?? "—"}</td>
                    <td className="py-2"><StatusBadge status={m.estado} /></td>
                  </tr>
                ))}</Paginado>
              </tbody>
            </table>

            <ul className="divide-y divide-linea md:hidden">
              <Paginado como="item">{p.materias.map((m) => (
                <li key={`${m.origen}-${m.id}`} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium break-words">{m.nombre}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Origen m={m} />
                      <StatusBadge status={m.estado} />
                    </div>
                  </div>
                  <p className="shrink-0 text-right font-semibold tabular-nums">
                    {m.nota === null ? (m.letra ?? "—") : m.nota.toFixed(1)}
                    {m.nota !== null && m.letra && <span className="ml-1 text-xs text-tinta-3">{m.letra}</span>}
                  </p>
                </li>
              ))}</Paginado>
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Origen({ m }: { m: MateriaDelHistorial }) {
  const t = useTranslations("historialNotas");
  const Icono = m.origen === "g360" ? Sparkles : GraduationCap;

  return (
    <span className="inline-flex items-center gap-1 text-xs text-tinta-2">
      <Icono aria-hidden className="size-4" />
      {t(`origin.${m.origen}`)}
    </span>
  );
}
