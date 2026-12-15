import { getLocale, getTranslations } from "next-intl/server";

import { GrupoPersonasConFoto } from "@/components/app/avatar-persona";
import { StatusBadge } from "@/components/app/status-badge";
import { EntityLink } from "@/components/acciones/entity-link";
import { CalendarDays, ListChecks } from "@/components/ui/icon";
import type { Locale } from "@/i18n/routing";
import { fechaCorta } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type { ActividadProyecto, TareaTablero } from "@/server/operaciones/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Las tareas del proyecto agrupadas por actividad (ronda 4). Actividad y tarea son UN modelo: la actividad es
 * una agrupación opcional de tareas (`tarea.actividad_id`), no otro tipo de trabajo. Antes el detalle solo
 * contaba «3 de 7 tareas» por actividad y las tareas sin fechas no se veían en ninguna parte del proyecto.
 */
export async function TareasPorActividad({ tareas, actividades }: { tareas: readonly TareaTablero[]; actividades: readonly ActividadProyecto[] }) {
  const t = await getTranslations("admin.projectTasks");
  const idioma = (await getLocale()) as Locale;

  const grupos = [
    ...actividades.map((a) => ({ clave: a.id, nombre: a.nombre, responsableId: a.responsable_id, responsable: a.responsable, tareas: tareas.filter((x) => x.actividad_id === a.id) })),
    { clave: "sin", nombre: t("noActivity"), responsableId: null, responsable: null, tareas: tareas.filter((x) => !x.actividad_id) },
  ].filter((g) => g.tareas.length > 0);

  return (
    <section aria-labelledby="titulo-tareas-proyecto" className="space-y-4">
      <h2 id="titulo-tareas-proyecto" className="text-section flex items-center gap-2 text-tinta">
        <ListChecks aria-hidden className="size-[18px] text-tinta-2" />
        {t("title")}
      </h2>

      {grupos.length === 0 ? (
        <p className="text-meta">{t("empty")}</p>
      ) : (
        grupos.map((g) => {
          const hechas = g.tareas.filter((x) => x.estado === "completada").length;

          return (
            <div key={g.clave} className="rounded-card border border-linea bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea px-4 py-3">
                <h3 className="text-[15px] font-semibold text-tinta">{g.nombre}</h3>
                <div className="flex items-center gap-3 text-meta">
                  {g.responsableId && g.responsable && (
                    <EntityLink tipo="persona" id={g.responsableId}>
                      {g.responsable}
                    </EntityLink>
                  )}
                  <span>{t("progress", { done: hechas, total: g.tareas.length })}</span>
                </div>
              </div>
              <ul className="divide-y divide-linea">
                <Paginado como="item">{g.tareas.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
                    <StatusBadge status={x.estado} />
                    <span className={cn("min-w-0 flex-1 basis-48 text-sm text-tinta", x.estado === "completada" && "text-tinta-3 line-through")}>{x.titulo}</span>
                    {x.fecha_limite && (
                      <span className={cn("inline-flex items-center gap-1 text-meta", x.vencida && "font-semibold text-status-danger-fg")}>
                        <CalendarDays aria-hidden className="size-4" />
                        {fechaCorta(x.fecha_limite, idioma)}
                      </span>
                    )}
                    {x.asignados_personas.length > 0 && <GrupoPersonasConFoto personas={x.asignados_personas} />}
                  </li>
                ))}</Paginado>
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}
