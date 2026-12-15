import { BookOpen } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { Link } from "@/i18n/navigation";
import { claveDeClase } from "@/lib/clases";
import type { MateriaEnCurso } from "@/server/estudiantes/calificaciones";

import { Paginado } from "@/components/app/paginado";
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Las materias del período en curso: cada tarea con su nota sobre su máximo, la
 * suma de lo obtenido y la nota final (la del docente o, mientras no la ponga, la
 * propuesta con la misma cuenta que él ve).
 */
export function MateriasEnCurso({ materias }: { materias: readonly MateriaEnCurso[] }) {
  const t = useTranslations("historialNotas");

  if (materias.length === 0) return <EmptyState readOnly icon={BookOpen} title={t("current.empty")} />;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {materias.map((m) => {
        const clave = claveDeClase(m.clase.origen, m.clase.id);
        const final = m.notaDocente ?? m.propuesta;

        return (
          <article key={clave} className="flex flex-col overflow-hidden rounded-card border border-linea bg-card shadow-card">
            <header className="flex items-start justify-between gap-3 border-b border-linea p-4">
              <div className="min-w-0">
                <Link href={`/portal/estudiante/clases/${clave}`} className="font-semibold text-tinta hover:underline">
                  {m.clase.nombre}
                </Link>
                <p className="text-meta text-tinta-2">
                  {[t(`origin.${m.clase.origen}`), m.clase.periodo].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-kpi leading-none font-bold tabular-nums">{final === null ? "—" : final.toFixed(1)}</p>
                <p className="text-meta mt-1 text-tinta-3">
                  {m.notaDocente !== null ? t("current.finalByTeacher") : final !== null ? t("current.finalProposed") : t("current.finalPending")}
                </p>
              </div>
            </header>

            {m.tareas.length === 0 ? (
              <p className="text-meta p-4 text-tinta-3">{t("current.noTasks")}</p>
            ) : (
              <ul className="flex-1 divide-y divide-linea px-4">
                <Paginado como="item">{m.tareas.map((tarea) => (
                  <li key={tarea.id} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{tarea.titulo}</span>
                    {tarea.calificacion !== null ? (
                      <span className="shrink-0 font-semibold tabular-nums">
                        {num(tarea.calificacion)} <span className="font-normal text-tinta-3">/ {num(tarea.puntaje_maximo)}</span>
                      </span>
                    ) : (
                      <StatusBadge status={tarea.vencida ? "vencida" : (tarea.estado_entrega ?? "pendiente")} />
                    )}
                  </li>
                ))}</Paginado>
              </ul>
            )}

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-linea bg-muted/40 px-4 py-3 text-sm">
              <span className="text-tinta-2">{t("current.graded", { graded: m.calificadas, total: m.tareas.length })}</span>
              <span className="font-semibold tabular-nums">
                {t("current.sum", { got: num(m.suma), max: num(m.sumaMaxima) })}
              </span>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
