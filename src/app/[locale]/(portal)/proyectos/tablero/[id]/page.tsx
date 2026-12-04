import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft, CalendarDays, FolderKanban, Layers, ListTodo } from "@/components/ui/icon";

import { EntityLink } from "@/components/acciones/entity-link";
import { TareasPorActividad } from "@/components/operaciones/tareas-por-actividad";
import { AvatarPersona, PersonaConFoto } from "@/components/app/avatar-persona";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/app/status-badge";

import { ActividadesProyecto } from "@/components/operaciones/actividades-proyecto";
import { EquipoProyecto } from "@/components/operaciones/equipo-proyecto";
import { GanttBase } from "@/components/ui/gantt-base";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { moverBarra } from "@/server/calendario/acciones-gantt";
import { hoyEnLaBase } from "@/server/calendario/gantt";
import { esIncoherente, tramoDe, type SeccionTiempo } from "@/lib/linea-tiempo";
import { actividadesDeProyecto, tareasDelTablero, usuariosAsignables } from "@/server/operaciones/consultas";
import { proyectoParaGantt } from "@/server/operaciones/gantt-consultas";
import { equipoDeProyecto, participaEnProyecto } from "@/server/operaciones/torre-consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}): Promise<Metadata> {
  const { id, locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin" });
  const proyecto = await proyectoParaGantt(id);
  if (!proyecto) return { title: t("projects.notFound") };

  return { title: `Gantt: ${proyecto.nombre} · Portal GlobalEffect` };
}

export default async function PaginaDetalleProyectoGantt({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id, locale } = await params;
  if (!UUID.test(id)) notFound();

  // Coordinación entra con `operaciones.leer`. Quien participa en el proyecto
  // entra aunque su rol no lo tenga: su torre y el aviso de «te sumaron» lo
  // mandan aquí, y sin esto Habitudes, contabilidad o el chofer rebotaban a su
  // portal. Sin ninguna de las dos, `requerirPermiso` lo devuelve a su portal.
  const sesion = await requerirUsuario();
  const verOperaciones = usuarioTienePermiso(sesion, "operaciones.leer");
  const usuario =
    verOperaciones || (await participaEnProyecto(sesion.id, id))
      ? sesion
      : await requerirPermiso("operaciones.leer");
  const puedeEditar = usuarioTienePermiso(usuario, "operaciones.escribir");

  const proyecto = await proyectoParaGantt(id);
  if (!proyecto) notFound();

  // El equipo solo lo ve y lo toca coordinación: es reparto de trabajo.
  const [equipo, personas, mensajes] = puedeEditar
    ? await Promise.all([equipoDeProyecto(id), usuariosAsignables(), mensajesCliente(["torre"])])
    : [null, [], null];
  const [actividades, mensajesAdmin, tareasProyecto] = await Promise.all([
    actividadesDeProyecto(id),
    mensajesCliente(["admin"]),
    tareasDelTablero({ usuarioId: usuario.id, puedeTodo: puedeEditar, proyectoId: id }),
  ]);

  const [t, tNav, tc, tl, hoy] = await Promise.all([
    getTranslations({ locale, namespace: "admin" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "calendar" }),
    getTranslations({ locale, namespace: "lineaTiempo" }),
    hoyEnLaBase(),
  ]);

  // Las tareas se agrupan por fase, en el orden de las fases; las que no
  // tienen fase cuelgan del proyecto.
  const porFase = new Map<string, SeccionTiempo>();
  for (const tarea of proyecto.tareas) {
    if (esIncoherente({ inicio: tarea.fecha_inicio, fin: tarea.fecha_limite })) continue;

    const titulo = tarea.fase_nombre ?? proyecto.nombre;
    const seccion = porFase.get(titulo) ?? { clave: titulo, titulo, barras: [] };
    seccion.barras.push({
      id: tarea.id,
      clase: "tarea",
      claseEtiqueta: tarea.es_hito ? tl("milestone") : tc("gantt.kind.tarea"),
      titulo: tarea.titulo,
      grupo: null,
      inicio: tarea.fecha_inicio,
      fin: tarea.fecha_limite,
      detalle: tarea.asignados,
      editable: puedeEditar,
      progreso: tarea.progreso,
      hito: tarea.es_hito,
      estado: tarea.estado,
      prioridad: tarea.prioridad,
      tono: tarea.estado === "completada" ? "apagado" : "marca",
      dependenciasIds: tarea.dependencias_ids,
    });
    porFase.set(titulo, seccion);
  }
  // Las actividades con fechas van arriba como su propia sección: el Gantt
  // enseña el año del proyecto y dentro de él las tareas por fase.
  const barrasActividad = actividades
    .filter(
      (a) =>
        a.fecha_inicio !== null &&
        a.fecha_fin !== null &&
        !esIncoherente({ inicio: a.fecha_inicio, fin: a.fecha_fin }),
    )
    .map((a) => ({
      id: a.id,
      clase: "actividad",
      claseEtiqueta: t("activities.title"),
      titulo: a.nombre,
      grupo: null,
      inicio: a.fecha_inicio as string,
      fin: a.fecha_fin as string,
      detalle: a.responsable,
      editable: false,
      progreso: a.tareas > 0 ? Math.round((a.hechas / a.tareas) * 100) : 0,
      hito: false,
      estado: a.estado,
      prioridad: a.prioridad,
      tono: a.estado === "completado" ? ("apagado" as const) : ("marca" as const),
      dependenciasIds: [],
    }));
  const secciones: SeccionTiempo[] = [
    ...(barrasActividad.length > 0
      ? [{ clave: "actividades", titulo: t("activities.title"), barras: barrasActividad }]
      : []),
    ...porFase.values(),
  ];
  const rango = tramoDe(secciones.flatMap((s) => s.barras), hoy);

  return (
    <div className="animate-entrada space-y-6">
      {/* Barra superior con navegación */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href={verOperaciones ? "/proyectos/tablero" : "/bandeja?tab=tareas"}
              className="inline-flex items-center text-xs font-semibold text-marca-600 hover:underline"
            >
              <ChevronLeft className="size-4 mr-1" />
              {verOperaciones ? t("projects.backToProjects") : tNav("controlTower")}
            </Link>
          </div>
          <h1 className="text-page flex items-center gap-2.5">
            <FolderKanban className="size-5 text-marca-500" />
            {proyecto.nombre}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge status={proyecto.estado} />
          {/* Con cuenta vinculada el líder abre su vista rápida; si solo es texto, queda como antes. */}
          {proyecto.responsable &&
            (proyecto.responsable_id ? (
              <span className="flex items-center gap-1.5 text-xs font-medium text-tinta-2">
                <AvatarPersona url={proyecto.responsable_foto} tamano="sm" />
                <EntityLink tipo="persona" id={proyecto.responsable_id}>
                  {t("projects.leader", { nombre: proyecto.responsable })}
                </EntityLink>
              </span>
            ) : (
              <PersonaConFoto
                nombre={t("projects.leader", { nombre: proyecto.responsable })}
                url={proyecto.responsable_foto}
                tamano="sm"
                className="text-xs font-medium text-tinta-2"
              />
            ))}
        </div>
      </div>

      <NextIntlClientProvider messages={mensajesAdmin}>
        <ActividadesProyecto
          proyectoId={id}
          actividades={actividades}
          personas={personas}
          puedeEscribir={puedeEditar}
        />
      </NextIntlClientProvider>

      <TareasPorActividad tareas={tareasProyecto} actividades={actividades} />

      {rango && (
        <GanttBase
          secciones={secciones}
          inicio={rango.inicio}
          fin={rango.fin}
          hoy={hoy}
          alMover={puedeEditar ? moverBarra : undefined}
        />
      )}

      {equipo && mensajes && (
        <NextIntlClientProvider messages={mensajes}>
          <EquipoProyecto proyectoId={id} equipo={equipo} personas={personas} />
        </NextIntlClientProvider>
      )}
    </div>
  );
}
