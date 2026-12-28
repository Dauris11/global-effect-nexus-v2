"use client";

import { useMemo, useState, useTransition } from "react";
import { TextoConFormato } from "@/components/ui/texto-con-formato";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  Loader2,
  Save, ClipboardCheck } from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/app/empty-state";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { fechaCorta } from "@/lib/fechas";
import type { EntregaRevisable, TareaRevisable } from "@/lib/revision-entregas";
import { cn } from "@/lib/utils";
import { calificarEntregaMoodleAction } from "@/server/moodle/acciones";

import { Paginado } from "@/components/app/paginado";
type Filtro = "pendientes" | "calificadas" | "todas";

/**
 * El único sitio donde el docente califica. Elige la tarea, ve la lista de
 * quienes entregaron y, al lado, LO QUE ENVIÓ (el archivo en vista previa y el
 * texto), con la nota y el comentario debajo. «Guardar y siguiente» salta a la
 * próxima entrega por calificar de la misma tarea, para revisar sin volver a la
 * lista.
 *
 * Una nota guardada actualiza la lista al instante, sin recargar: el estado
 * local manda hasta que el servidor revalida.
 */
export function RevisorEntregas({
  tareas,
  tareaInicialId,
  idioma,
}: {
  tareas: readonly TareaRevisable[];
  tareaInicialId?: string;
  idioma: "es" | "en";
}) {
  const t = useTranslations("teacherPortal.review");
  const tSub = useTranslations("teacherPortal.submissions");

  const [unidadFiltro, setUnidadFiltro] = useState<string>("todas");
  const [tareaId, setTareaId] = useState(
    tareas.find((tarea) => tarea.id === tareaInicialId)?.id ?? tareas[0]?.id ?? "",
  );
  const [filtro, setFiltro] = useState<Filtro>("pendientes");
  const [elegidaId, setElegidaId] = useState<string | null>(null);
  // Lo ya calificado en esta sesión: nota y comentario por id de entrega.
  const [guardadas, setGuardadas] = useState<
    Record<string, { calificacion: number; comentario: string }>
  >({});

  const unidades = useMemo(
    () => Array.from(new Set(tareas.map((item) => item.unidad).filter(Boolean))),
    [tareas],
  );

  const tareasFiltradas = useMemo(
    () => (unidadFiltro === "todas" ? tareas : tareas.filter((item) => item.unidad === unidadFiltro)),
    [tareas, unidadFiltro],
  );

  const tarea =
    tareasFiltradas.find((candidata) => candidata.id === tareaId) ??
    tareasFiltradas[0] ??
    tareas.find((candidata) => candidata.id === tareaId);

  const entregas = useMemo(
    () =>
      (tarea?.entregas ?? []).map((entrega) => {
        const guardada = guardadas[entrega.id];

        return guardada
          ? { ...entrega, estado: "calificado", ...guardada }
          : entrega;
      }),
    [tarea, guardadas],
  );

  const pendientes = entregas.filter((entrega) => entrega.estado !== "calificado");
  const visibles = entregas.filter((entrega) =>
    filtro === "todas"
      ? true
      : filtro === "pendientes"
        ? entrega.estado !== "calificado"
        : entrega.estado === "calificado",
  );
  const elegida =
    visibles.find((entrega) => entrega.id === elegidaId) ?? visibles[0] ?? null;

  const totalPendientes = (tareaX: TareaRevisable) =>
    tareaX.entregas.filter(
      (entrega) => entrega.estado !== "calificado" && !guardadas[entrega.id],
    ).length;

  if (tareas.length === 0) {
    // Vacío con acción (docs/ux-rules): sin entregas, lo útil es ir a las clases a asignar una tarea.
    return (
      <EmptyState
        icon={FileCheck2}
        title={tSub("empty")}
        action={
          <Button asChild variant="secondary">
            <Link href="/portal/profesor/clases">{tSub("emptyAction")}</Link>
          </Button>
        }
      />
    );
  }

  function alGuardar(id: string, calificacion: number, comentario: string) {
    setGuardadas((previas) => ({ ...previas, [id]: { calificacion, comentario } }));
    // Salta a la siguiente por calificar; si no queda ninguna, se queda en la actual.
    const siguiente = pendientes.find((entrega) => entrega.id !== id);
    if (siguiente) {
      setElegidaId(siguiente.id);

      return;
    }
    // Se acabó la tarea: pasa a la siguiente que aún tenga algo por calificar.
    const otra = tareas.find(
      (candidata) =>
        candidata.id !== tareaId &&
        candidata.entregas.some((entrega) => entrega.estado !== "calificado" && !guardadas[entrega.id]),
    );
    if (otra) {
      setTareaId(otra.id);
      setElegidaId(null);
    }
  }

  const indiceTarea = tareasFiltradas.findIndex((candidata) => candidata.id === tarea?.id);
  const pendientesTareaActual = tarea ? totalPendientes(tarea) : 0;

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-end">
          {unidades.length > 1 && (
            <div className="min-w-0 space-y-1.5 sm:w-64">
              <label htmlFor="selector-curso-revisor" className="text-xs font-medium text-tinta-2">
                {t("selectCourse")}
              </label>
              <select
                id="selector-curso-revisor"
                value={unidadFiltro}
                onChange={(e) => {
                  const nuevaUnidad = e.target.value;
                  setUnidadFiltro(nuevaUnidad);
                  const primera =
                    nuevaUnidad === "todas"
                      ? tareas[0]
                      : tareas.find((item) => item.unidad === nuevaUnidad);
                  if (primera) setTareaId(primera.id);
                  setElegidaId(null);
                }}
                className="campo w-full"
              >
                <option value="todas">{t("allCourses")}</option>
                {unidades.map((u) => {
                  const pendCurso = tareas
                    .filter((item) => item.unidad === u)
                    .reduce((acc, item) => acc + totalPendientes(item), 0);
                  const sufijo = pendCurso > 0 ? t("pendingCount", { n: pendCurso }) : t("filter.done");
                  return (
                    <option key={u} value={u}>
                      {u} ({sufijo})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1.5">
            <label htmlFor="selector-tarea-revisor" className="text-xs font-medium text-tinta-2">
              {t("selectTask")}
            </label>
            <div className="flex items-center gap-2">
              <select
                id="selector-tarea-revisor"
                value={tarea?.id ?? ""}
                onChange={(e) => {
                  setTareaId(e.target.value);
                  setElegidaId(null);
                }}
                className="campo w-full max-w-xl"
              >
                {tareasFiltradas.map((candidata) => {
                  const pend = totalPendientes(candidata);
                  const sufijo = pend > 0 ? t("pendingCount", { n: pend }) : t("filter.done");
                  return (
                    <option key={candidata.id} value={candidata.id}>
                      {unidadFiltro === "todas" && unidades.length > 1
                        ? `${candidata.titulo} · ${candidata.unidad} (${sufijo})`
                        : `${candidata.titulo} (${sufijo})`}
                    </option>
                  );
                })}
              </select>

              {tareasFiltradas.length > 1 && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={indiceTarea <= 0}
                    onClick={() => {
                      const anterior = tareasFiltradas[indiceTarea - 1];
                      if (anterior) {
                        setTareaId(anterior.id);
                        setElegidaId(null);
                      }
                    }}
                    aria-label={t("prevTask")}
                    title={t("prevTask")}
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={indiceTarea < 0 || indiceTarea >= tareasFiltradas.length - 1}
                    onClick={() => {
                      const siguiente = tareasFiltradas[indiceTarea + 1];
                      if (siguiente) {
                        setTareaId(siguiente.id);
                        setElegidaId(null);
                      }
                    }}
                    aria-label={t("nextTask")}
                    title={t("nextTask")}
                  >
                    <ChevronRight className="size-4" aria-hidden />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["pendientes", "calificadas", "todas"] as const).map((valor) => (
            <button
              key={valor}
              type="button"
              aria-pressed={filtro === valor}
              onClick={() => setFiltro(valor)}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-3.5 text-xs font-medium transition-colors",
                filtro === valor
                  ? "border-marca-500 bg-marca-50 text-marca-700"
                  : "border-linea bg-card text-tinta-2 hover:bg-muted/50",
              )}
            >
              {t(`filter.${valor}`)}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)]">
        <aside>
          <Card className="overflow-hidden">
            <header className="flex items-center justify-between gap-2 border-b border-linea px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-tinta">{t("studentsHeading")}</p>
                {tarea && <p className="text-meta truncate text-tinta-2">{tarea.unidad}</p>}
              </div>
              {pendientesTareaActual > 0 ? (
                <StatusBadge status="pendiente" label={String(pendientesTareaActual)} />
              ) : (
                <StatusBadge status="completado" label={t("filter.done")} />
              )}
            </header>

            <div className="p-2.5">
              {visibles.length === 0 ? (
                <EmptyState readOnly icon={ClipboardCheck} title={tSub("empty")} className="border-0 py-8" />
              ) : (
                <ul className="space-y-1.5">
                  <Paginado como="item" porPagina={8}>
                    {visibles.map((entrega) => {
                      const activa = elegida?.id === entrega.id;
                      const calificada = entrega.estado === "calificado";
                      const Icono = calificada ? CheckCircle2 : entrega.estado === "tarde" ? Clock : Circle;

                      return (
                        <li key={entrega.id}>
                          <button
                            type="button"
                            onClick={() => setElegidaId(entrega.id)}
                            aria-current={activa ? "true" : undefined}
                            className={cn(
                              "flex min-h-11 w-full items-center gap-2.5 rounded-control border px-3 py-2 text-left transition-colors",
                              activa
                                ? "border-marca-500 bg-marca-50"
                                : "border-linea bg-card hover:bg-muted/50",
                            )}
                          >
                            <Icono
                              className={cn(
                                "size-4 shrink-0",
                                calificada ? "text-status-success-fg" : "text-tinta-3",
                              )}
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium text-tinta">
                              {entrega.estudiante}
                            </span>
                            {calificada && entrega.calificacion !== null && (
                              <span className="text-xs font-semibold text-tinta-2 tabular-nums">
                                {entrega.calificacion}/{tarea?.puntajeMaximo}
                              </span>
                            )}
                            {entrega.estado === "tarde" && (
                              <Badge variant="outline" className="text-xs">
                                {tSub("late")}
                              </Badge>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </Paginado>
                </ul>
              )}
            </div>
          </Card>
        </aside>

        <section aria-live="polite" className="min-w-0">
          {elegida && tarea ? (
            <DetalleEntrega
              key={elegida.id}
              entrega={elegida}
              puntajeMaximo={tarea.puntajeMaximo}
              idioma={idioma}
              hayOtraPendiente={pendientes.some((entrega) => entrega.id !== elegida.id)}
              alGuardar={alGuardar}
            />
          ) : (
            <EmptyState icon={FileCheck2} title={t("pick")} readOnly />
          )}
        </section>
      </div>
    </div>
  );
}

function DetalleEntrega({
  entrega,
  puntajeMaximo,
  idioma,
  hayOtraPendiente,
  alGuardar,
}: {
  entrega: EntregaRevisable;
  puntajeMaximo: number;
  idioma: "es" | "en";
  hayOtraPendiente: boolean;
  alGuardar: (id: string, calificacion: number, comentario: string) => void;
}) {
  const t = useTranslations("teacherPortal.review");
  const tSub = useTranslations("teacherPortal.submissions");
  const tProf = useTranslations("teacherPortal.assignedSubjects");
  const [nota, setNota] = useState(entrega.calificacion !== null ? String(entrega.calificacion) : "");
  const [comentario, setComentario] = useState(entrega.comentario ?? "");
  const [error, setError] = useState(false);
  const [guardando, iniciar] = useTransition();

  const sinContenido = !entrega.enlace && !entrega.textoRespuesta;

  function guardar() {
    setError(false);
    iniciar(async () => {
      const datos = new FormData();
      datos.set("entrega_id", entrega.id);
      datos.set("calificacion", nota);
      datos.set("comentario_profesor", comentario);
      const respuesta = await calificarEntregaMoodleAction(datos);

      if (respuesta.ok) alGuardar(entrega.id, Number(nota), comentario);
      else setError(true);
    });
  }

  // Enter guarda y salta a la siguiente: calificar diez entregas sin tocar el ratón.
  const alEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && nota.trim() !== "" && !guardando) {
      e.preventDefault();
      guardar();
    }
  };

  return (
    <div className="space-y-4 rounded-card border border-linea bg-card p-4 shadow-card md:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="texto-titulo-tarjeta">{entrega.estudiante}</h2>
          <p className="texto-meta">
            {entrega.fechaEntrega ? fechaCorta(entrega.fechaEntrega, idioma) : "—"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {entrega.estado === "tarde" && <Badge variant="outline">{tSub("late")}</Badge>}
          {entrega.enlace && (
            <>
              <a
                href={entrega.enlace}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-marca-700 hover:underline"
              >
                <ExternalLink className="size-4" />
                {tProf("openAttachment")}
              </a>
              <a
                href={entrega.enlace}
                download
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-marca-700 hover:underline"
              >
                <Download className="size-4" />
                {t("download")}
              </a>
            </>
          )}
        </div>
      </header>

      {entrega.enlace && entrega.tipoAdjunto === "pdf" && (
        <iframe
          src={entrega.enlace}
          title={t("previewOf", { nombre: entrega.estudiante })}
          className="h-[60vh] w-full rounded-control border border-linea bg-muted/30"
        />
      )}
      {entrega.enlace && entrega.tipoAdjunto === "imagen" && (
        // eslint-disable-next-line @next/next/no-img-element -- enlace firmado y externo: next/image no lo optimiza
        <img
          src={entrega.enlace}
          alt={t("previewOf", { nombre: entrega.estudiante })}
          className="max-h-[60vh] w-full rounded-control border border-linea bg-muted/30 object-contain"
        />
      )}

      {entrega.textoRespuesta && (
        <div className="max-h-96 overflow-y-auto rounded-control bg-muted/50 p-3">
          <TextoConFormato texto={entrega.textoRespuesta} />
        </div>
      )}

      {sinContenido && <p className="text-sm text-tinta-3">{t("nothingAttached")}</p>}

      <div className="grid gap-2 border-t border-linea pt-4 sm:grid-cols-[140px_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <label htmlFor={`nota-${entrega.id}`} className="text-sm font-medium">
            {tSub("grade", { max: puntajeMaximo })}
          </label>
          <Input
            id={`nota-${entrega.id}`}
            type="number"
            min={0}
            max={puntajeMaximo}
            step="0.5"
            value={nota}
            autoFocus
            onChange={(e) => setNota(e.target.value)}
            onKeyDown={alEnter}
            placeholder={`/ ${puntajeMaximo}`}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`comentario-${entrega.id}`} className="text-sm font-medium">
            {tProf("feedbackPlaceholder")}
          </label>
          <Input
            id={`comentario-${entrega.id}`}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            onKeyDown={alEnter}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-status-danger-fg">
          <AlertCircle className="size-4" aria-hidden />
          {tProf("gradeError")}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="button" cargando={guardando} disabled={nota.trim() === ""} onClick={guardar}>
          {guardando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {hayOtraPendiente && entrega.estado !== "calificado" ? t("saveNext") : t("save")}
        </Button>
      </div>
    </div>
  );
}
