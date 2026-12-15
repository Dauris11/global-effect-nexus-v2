"use client";

import { CalendarDays, Pencil } from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { PersonaConFoto } from "@/components/app/avatar-persona";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { COLUMNAS_PROYECTO, visualEstado } from "@/lib/estados-trabajo";
import { fechaCorta } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type { ProyectoConAvance } from "@/server/operaciones/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Los proyectos como lista agrupada por estado (planificación, en curso, pausado, completado), la
 * otra forma de ver el tablero: cuando hay muchos, una lista se lee de un vistazo y se imprime.
 *
 * Cada grupo abre con el color e icono de su estado (estándar `est-*`, regla 1); dentro, nombre,
 * responsable, fechas y avance. En el móvil cada proyecto es una tarjeta; desde `md`, una fila.
 */
export function ListaProyectos({
  proyectos,
  puedeEscribir,
  alEditar,
}: {
  proyectos: readonly ProyectoConAvance[];
  puedeEscribir: boolean;
  alEditar: (id: string) => void;
}) {
  const t = useTranslations("admin");
  const idioma = useLocale() as Locale;

  return (
    <div className="space-y-6">
      {COLUMNAS_PROYECTO.map((estado) => {
        const delEstado = proyectos.filter((p) => p.estado === estado);
        const visual = visualEstado(estado);
        const Icono = visual.icono;

        if (delEstado.length === 0) return null;

        return (
          <section key={estado} aria-labelledby={`estado-${estado}`} className="space-y-2">
            <h2 id={`estado-${estado}`} className="text-section flex items-center gap-2 font-semibold">
              <span className={cn("flex size-7 items-center justify-center rounded-full", visual.suave, visual.texto)}>
                <Icono aria-hidden className="size-4" />
              </span>
              {t(`projectStatus.${estado}` as never)}
              <span className="text-tinta-3">({delEstado.length})</span>
            </h2>

            <ul className="divide-y divide-linea overflow-hidden rounded-card border border-linea bg-card">
              <Paginado como="item">{delEstado.map((p) => {
                const avance = p.tareas > 0 ? Math.round((p.hechas / p.tareas) * 100) : null;

                return (
                  <li key={p.id} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_9rem_2.25rem] md:items-center md:gap-4">
                    <Link href={`/proyectos/tablero/${p.id}`} className="text-body min-w-0 truncate font-semibold text-tinta hover:text-marca-600">
                      {p.nombre}
                    </Link>
                    {p.responsable ? (
                      <PersonaConFoto nombre={p.responsable} url={p.responsable_foto} tamano="sm" className="text-meta" />
                    ) : (
                      <span className="text-meta">—</span>
                    )}
                    <span className="text-meta inline-flex items-center gap-1.5">
                      <CalendarDays aria-hidden className="size-4 shrink-0" />
                      {p.fecha_inicio || p.fecha_fin ? `${fechaCorta(p.fecha_inicio, idioma)} — ${fechaCorta(p.fecha_fin, idioma)}` : "—"}
                    </span>
                    <span className="flex items-center gap-2">
                      <Progress value={avance ?? 0} className="flex-1" />
                      <b className="text-meta w-9 text-right text-tinta tabular-nums">{avance === null ? "—" : `${avance}%`}</b>
                    </span>
                    {puedeEscribir ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => alEditar(p.id)}
                        aria-label={`${t("editProject.edit")} · ${p.nombre}`}
                        title={t("editProject.edit")}
                        className="justify-self-start md:justify-self-end"
                      >
                        <Pencil className="size-4" />
                      </Button>
                    ) : (
                      <span className="hidden md:block" />
                    )}
                  </li>
                );
              })}</Paginado>
            </ul>
          </section>
        );
      })}
    </div>
  );
}
