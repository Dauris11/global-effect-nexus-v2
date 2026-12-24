"use client";

import { useState } from "react";
import { BookOpen, CalendarX2, ChevronLeft, ChevronRight } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/app/empty-state";
import { FilaPildoras, PildoraFiltro } from "@/components/app/pildora-filtro";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { claveDeClase } from "@/lib/clases";
import { cn } from "@/lib/utils";
import type { CuatrimestreConMaterias, MateriaEnCurso } from "@/server/estudiantes/calificaciones";

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const POR_PAGINA_MATERIAS = 2;
const POR_PAGINA_TAREAS = 4;

/**
 * Tarjeta individual de una materia: hoja paginada de tareas/exámenes (4 por
 * vista) para que todas las tarjetas tengan una altura uniforme y no se estiren
 * indefinidamente al agregar trabajos o exámenes corregidos.
 */
function TarjetaMateria({ m }: { m: MateriaEnCurso }) {
  const t = useTranslations("historialNotas");
  const [paginaTareas, setPaginaTareas] = useState(1);

  const clave = claveDeClase(m.clase.origen, m.clase.id);
  const final = m.notaDocente ?? m.propuesta;
  const totalPaginas = Math.max(1, Math.ceil(m.tareas.length / POR_PAGINA_TAREAS));
  const paginaActual = Math.min(paginaTareas, totalPaginas);
  const inicio = (paginaActual - 1) * POR_PAGINA_TAREAS;
  const tareasVisibles = m.tareas.slice(inicio, inicio + POR_PAGINA_TAREAS);

  return (
    <article className="flex flex-col overflow-hidden rounded-card border border-linea bg-card shadow-card">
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
        <div className="flex flex-1 items-center lg:min-h-[12.5rem] justify-center p-4">
          <p className="text-meta text-center text-tinta-3">{t("current.noTasks")}</p>
        </div>
      ) : (
        <ul
          className={cn(
            "flex-1 divide-y divide-linea px-4",
            // Alto fijo solo donde evita un salto: al pasar de página y en dos columnas. En el teléfono dejaba un hueco.
            totalPaginas > 1 ? "min-h-[12.5rem]" : "lg:min-h-[12.5rem]",
          )}
        >
          {tareasVisibles.map((tarea) => (
            <li key={tarea.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{tarea.titulo}</span>
              {tarea.calificacion !== null ? (
                <span className="shrink-0 font-semibold tabular-nums">
                  {num(tarea.calificacion)} <span className="font-normal text-tinta-3">/ {num(tarea.puntaje_maximo)}</span>
                </span>
              ) : (
                <StatusBadge status={tarea.vencida ? "vencida" : (tarea.estado_entrega ?? "pendiente")} />
              )}
            </li>
          ))}
        </ul>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-linea bg-muted/40 px-4 py-3 text-sm">
        <span className="text-tinta-2">{t("current.graded", { graded: m.calificadas, total: m.tareas.length })}</span>

        <div className="flex items-center gap-3">
          {totalPaginas > 1 && (
            <div className="flex items-center gap-1" role="group" aria-label={t("current.pageOf", { page: paginaActual, total: totalPaginas })}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={paginaActual <= 1}
                onClick={() => setPaginaTareas((p) => Math.max(1, p - 1))}
                aria-label={t("current.prevPage")}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Button>
              <span className="min-w-10 text-center text-xs font-medium text-tinta-2 tabular-nums">
                {t("current.pageOf", { page: paginaActual, total: totalPaginas })}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={paginaActual >= totalPaginas}
                onClick={() => setPaginaTareas((p) => Math.min(totalPaginas, p + 1))}
                aria-label={t("current.nextPage")}
              >
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          )}

          <span className="font-semibold tabular-nums">
            {t("current.sum", { got: num(m.suma), max: num(m.sumaMaxima) })}
          </span>
        </div>
      </footer>
    </article>
  );
}

/**
 * Vista hojeable de materias y sus tareas/exámenes, con selector de
 * cuatrimestre (actual e histórico), meta configurable de clases por
 * cuatrimestre y aviso si un cuatrimestre no se dará.
 */
export function MateriasEnCurso({
  materias,
  cuatrimestres = [],
}: {
  materias: readonly MateriaEnCurso[];
  cuatrimestres?: readonly CuatrimestreConMaterias[];
}) {
  const t = useTranslations("historialNotas");
  const inicial = materias.length > 0 ? "en_curso" : (cuatrimestres[0]?.periodoId ?? "en_curso");
  const [seleccion, setSeleccion] = useState<string>(inicial);
  const [paginaMaterias, setPaginaMaterias] = useState(1);

  const cuatrimestreActivo = cuatrimestres.find((c) => c.periodoId === seleccion) ?? null;
  const listaActiva = seleccion === "en_curso" ? materias : (cuatrimestreActivo?.materias ?? []);

  const cambiarFiltro = (valor: string) => {
    setSeleccion(valor);
    setPaginaMaterias(1);
  };

  if (materias.length === 0 && cuatrimestres.length === 0) {
    return <EmptyState readOnly icon={BookOpen} title={t("current.empty")} />;
  }

  const totalPaginasMaterias = Math.max(1, Math.ceil(listaActiva.length / POR_PAGINA_MATERIAS));
  const paginaActual = Math.min(paginaMaterias, totalPaginasMaterias);
  const inicio = (paginaActual - 1) * POR_PAGINA_MATERIAS;
  const visibles = listaActiva.slice(inicio, inicio + POR_PAGINA_MATERIAS);

  const cuatrimestreEnCurso = cuatrimestres.find((c) => c.estado === "activo") ?? null;
  const metaRequerida =
    seleccion === "en_curso"
      ? (cuatrimestreEnCurso?.clasesRequeridas ?? 0)
      : (cuatrimestreActivo?.clasesRequeridas ?? 0);

  return (
    <div className="space-y-4">
      {cuatrimestres.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilaPildoras etiqueta={t("expediente.filterTerm")}>
            {materias.length > 0 && (
              <PildoraFiltro
                etiqueta={t("current.inProgressTab")}
                activo={seleccion === "en_curso"}
                onClick={() => cambiarFiltro("en_curso")}
              />
            )}
            {cuatrimestres.map((c) => (
              <PildoraFiltro
                key={c.periodoId}
                etiqueta={c.nombre}
                activo={seleccion === c.periodoId}
                onClick={() => cambiarFiltro(c.periodoId)}
              />
            ))}
          </FilaPildoras>

          {metaRequerida > 0 && !(cuatrimestreActivo?.noSeDara) && (
            <span className="inline-flex items-center rounded-full bg-marca-50 px-3 py-1 text-xs font-medium text-marca-700 tabular-nums">
              {t("current.requiredClasses", { count: listaActiva.length, required: metaRequerida })}
            </span>
          )}
        </div>
      )}

      {cuatrimestreActivo?.noSeDara ? (
        <EmptyState
          readOnly
          icon={CalendarX2}
          title={t("current.termNotOffered")}
          description={t("current.termNotOfferedHint")}
        />
      ) : listaActiva.length === 0 ? (
        <EmptyState readOnly icon={BookOpen} title={t("current.empty")} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {visibles.map((m) => (
              <TarjetaMateria key={`${m.clase.periodo_id ?? "p"}-${claveDeClase(m.clase.origen, m.clase.id)}`} m={m} />
            ))}
          </div>

          {totalPaginasMaterias > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-meta text-tinta-2 tabular-nums">
                {t("current.cardsRange", {
                  from: inicio + 1,
                  to: Math.min(inicio + POR_PAGINA_MATERIAS, listaActiva.length),
                  total: listaActiva.length,
                })}
              </p>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={paginaActual <= 1}
                  onClick={() => setPaginaMaterias((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                  {t("current.prevPage")}
                </Button>
                <span className="min-w-14 text-center text-xs font-medium text-tinta-2 tabular-nums">
                  {t("current.pageOf", { page: paginaActual, total: totalPaginasMaterias })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={paginaActual >= totalPaginasMaterias}
                  onClick={() => setPaginaMaterias((p) => Math.min(totalPaginasMaterias, p + 1))}
                >
                  {t("current.nextPage")}
                  <ChevronRight className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
