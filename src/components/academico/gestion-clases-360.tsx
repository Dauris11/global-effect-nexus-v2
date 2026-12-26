"use client";

import { useActionState, useState, useTransition } from "react";
import {
  CalendarCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  Info,
  ListChecks,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Users,
} from "@/components/ui/icon";
import { useTranslations } from "next-intl";

import { AsistenciaClase360 } from "@/components/academico/asistencia-clase-360";
import { FilaInscrito } from "@/components/academico/fila-inscrito-360";
import { GraficaAnillo, GraficaBarras } from "@/components/dashboard/graficas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/app/empty-state";
import { SidePanelForm } from "@/components/app/side-panel-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EditorMarkdown } from "@/components/ui/editor-markdown";
import { SelectorTipo } from "@/components/examenes/selector-tipo";
import { OpcionesEntrega } from "@/components/tareas/opciones-entrega";
import { MAXIMO_DESCRIPCION_TAREA, MAXIMO_MB_ENTREGA } from "@/lib/tareas-entrega";
import { NOTA_APROBADA } from "@/lib/notas";
import { AZUL, AZUL_OSCURO, CUADRO } from "@/lib/paleta";
import { Link, useRouter } from "@/i18n/navigation";
import { claveDeClase } from "@/lib/clases";
import type { TipoPregunta } from "@/lib/examenes";
import { cn } from "@/lib/utils";
import {
  borrarAsignacion360,
  publicarTarea,
  type EstadoAcademico,
} from "@/server/profesor/acciones";
import type { AsistenciaDeClases } from "@/server/profesor/asistencia";
import type {
  AsignacionDeClase360,
  Clase360,
  EntregaPorRevisar,
  InscritoEn360,
  PeriodoParaTarea,
} from "@/server/profesor/consultas";

import { Paginado } from "@/components/app/paginado";
const SELECTOR =
  "campo w-full";

/**
 * Las clases de Global Effect 360, del profesor o de todo el programa.
 *
 * Dos bloques, en el orden en que se usan:
 *
 *   1. Entregas por revisar. Va primero porque hay alguien esperando nota.
 *   2. Las clases: desplegar para ver quién está, cómo va y si entregó, poner
 *      tareas y cerrar la nota final de cada inscrito.
 *
 * El catálogo —crear o retirar una materia— no está aquí: se administra en
 * Prematrícula, y la pantalla lo dice.
 *
 * Los inscritos de cada clase llegan ya cargados desde el servidor, no se piden
 * al desplegar: son listas cortas —decenas, no miles— y una petición por clic
 * para veinte filas es peor experiencia y más código.
 */
export function GestionClases360({
  modo = "gestion",
  clases,
  inscritosPorClase,
  entregas,
  puedeCalificar,
  asistencia,
  puedeProgramar,
  periodosDeTarea,
  asignacionesPorClase = {},
  entregasPorAsignacion = {},
  claseInicialId = null,
  seccionInicial = null,
  notaMinima360 = NOTA_APROBADA,
}: {
  clases: readonly Clase360[];
  asistencia: AsistenciaDeClases;
  /** Períodos donde cada clase tiene inscritos: a cuál pertenece una tarea nueva. */
  periodosDeTarea: Record<string, PeriodoParaTarea[]>;
  /** Publicaciones (tareas, exámenes, materiales y anuncios) por clase de 360. */
  asignacionesPorClase?: Record<string, AsignacionDeClase360[]>;
  /** Todas las entregas (pendientes y calificadas) agrupadas por `asignacion_id`. */
  entregasPorAsignacion?: Record<string, readonly (EntregaPorRevisar & { enlace: string | null })[]>;
  /** `academico.escribir` o `docencia.impartir` en sus propias clases. */
  puedeProgramar: boolean;
  inscritosPorClase: Record<string, InscritoEn360[]>;
  entregas: readonly (EntregaPorRevisar & { enlace: string | null })[];
  /**
   * `calificaciones.registrar` o `docencia.impartir`: coordinación ve las notas
   * pero no las pone.
   */
  puedeCalificar: boolean;
  claseInicialId?: string | null;
  seccionInicial?: "asistencia" | "alumnos" | "tarea" | "publicaciones" | null;
  /** Nota mínima aprobatoria de Global Effect 360 (`becas.nota_minima_360`). */
  notaMinima360?: number;
  /** `reporte`: solo las cifras y gráficas (viven en /reportes/academico); `gestion`: la pantalla de trabajo, sin ellas. */
  modo?: "gestion" | "reporte";
}) {
  const t = useTranslations("academic.classes360");
  const [abierto, setAbierto] = useState<string | null>(
    seccionInicial === "alumnos" || (!seccionInicial && claseInicialId)
      ? claseInicialId
      : null,
  );
  const [tareaEn, setTareaEn] = useState<string | null>(
    seccionInicial === "tarea" ? claseInicialId : null,
  );
  const [publicacionesEn, setPublicacionesEn] = useState<string | null>(
    seccionInicial === "publicaciones" ? claseInicialId : null,
  );
  const [asistenciaEn, setAsistenciaEn] = useState<string | null>(
    seccionInicial === "asistencia" ? claseInicialId : null,
  );

  const claseDeTarea = tareaEn ? clases.find((c) => c.id === tareaEn) ?? null : null;

  const serieInscritos = [...clases]
    .map((c) => ({
      nombre: c.nombre.length > 20 ? `${c.nombre.slice(0, 19)}…` : c.nombre,
      valor: (inscritosPorClase[c.id] ?? []).length,
      color: AZUL,
    }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 6);

  const todasEntregas = Object.values(entregasPorAsignacion).flat();
  const calificadasCount = todasEntregas.filter(
    (e) => e.estado === "calificada",
  ).length;
  const serieEntregas = [
    { nombre: t("chartPending"), valor: entregas.length, color: AZUL_OSCURO },
    { nombre: t("chartGraded"), valor: calificadasCount, color: AZUL },
  ];
  const totalEntregas = entregas.length + calificadasCount;

  const resumen = (
    <>
      {clases.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">{t("chartEnrolledTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <GraficaBarras datos={serieInscritos} vacio={t("chartEmpty")} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">{t("chartSubmissionsTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid items-center gap-3 sm:grid-cols-2">
                <GraficaAnillo
                  datos={serieEntregas}
                  total={totalEntregas}
                  etiquetaTotal=""
                  vacio={t("chartEmpty")}
                />
                <ul className="divide-y divide-linea">
                  <Paginado como="item">{serieEntregas.map((fila) => (
                    <li key={fila.nombre} className="flex items-center gap-2 py-1.5 text-xs">
                      <span
                        aria-hidden
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: fila.color }}
                      />
                      <span className="flex-1 text-tinta-2">{fila.nombre}</span>
                      <span className="font-semibold text-tinta tabular-nums">{fila.valor}</span>
                    </li>
                  ))}</Paginado>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
  if (modo === "reporte") return <div className="space-y-5">{resumen}</div>;

  return (
    <div className="space-y-6">

      {/* ── 1. La calificación vive en un solo sitio: el revisor ── */}
      <Link
        href="/portal/profesor/por-calificar"
        className="rounded-card flex min-h-11 items-center justify-between gap-3 border border-linea bg-card p-4 shadow-card hover:shadow-elevada"
      >
        <span className="flex items-center gap-2 font-medium text-tinta">
          <GraduationCap className="size-4" />
          {t("reviewOpen")}
        </span>
        {entregas.length > 0 && (
          <Badge className="bg-tinta text-background">{entregas.length}</Badge>
        )}
      </Link>

      {/* ── 2. Clases ────────────────────────────────────────────── */}
      <Card>
        <CardContent className="pt-5">
          <CardTitle className="mb-1">
            <Sparkles className="size-4" />
            {t("classes")}
            <Badge className="bg-marca-500/15 text-marca-600 ml-1">
              {clases.length}
            </Badge>
          </CardTitle>

          {clases.length === 0 ? (
            <EmptyState icon={Sparkles} title={t("empty")} readOnly />
          ) : (
            <ul className="divide-linea divide-y">
              <Paginado como="item">{clases.map((clase) => (
                <li key={clase.id} id={`clase-${clase.id}`} className="scroll-mt-16 py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    <span
                      className={cn(
                        "rounded-control flex size-9 shrink-0 items-center justify-center",
                        clase.activa ? CUADRO.marca : CUADRO.neutro,
                      )}
                    >
                      <Sparkles className="size-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{clase.nombre}</p>
                      <p className="text-tinta-3 truncate text-xs">
                        {[clase.codigo, clase.horario, clase.aula]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      <p className="text-tinta-3 mt-1 flex flex-wrap gap-x-3 text-xs">
                        <span>
                          {t("enrolled")}: <b>{clase.inscritos}</b>
                        </span>
                        <span>
                          {t("tasks")}: <b>{clase.tareas}</b>
                        </span>
                        <span>
                          {t("withGrade")}: <b>{clase.con_nota}</b>
                        </span>
                        <span>
                          {t("average")}: <b>{clase.promedio?.toFixed(1) ?? "—"}</b>
                        </span>
                      </p>
                    </div>

                    {!clase.activa && (
                      <Badge className="bg-muted text-tinta-2 shrink-0">
                        {t("inactive")}
                      </Badge>
                    )}

                    {/* Teléfono: barra de cuatro acciones a todo el ancho (icono sobre texto, toques de 44 px), como la
                        barra de acciones de una app; antes era una fila de 480 px que se salía de la pantalla. */}
                    <div className="grid w-full grid-cols-4 gap-1 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={ACCION_CLASE}
                        aria-expanded={abierto === clase.id}
                        onClick={() => setAbierto(abierto === clase.id ? null : clase.id)}
                      >
                        <Users className="size-4" />
                        {abierto === clase.id ? t("hideStudents") : t("seeStudents")}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={ACCION_CLASE}
                        aria-expanded={publicacionesEn === clase.id}
                        onClick={() =>
                          setPublicacionesEn(
                            publicacionesEn === clase.id ? null : clase.id,
                          )
                        }
                      >
                        <FileText className="size-4" />
                        {t("seeTasks")}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={ACCION_CLASE}
                        aria-expanded={asistenciaEn === clase.id}
                        onClick={() =>
                          setAsistenciaEn(asistenciaEn === clase.id ? null : clase.id)
                        }
                      >
                        <CalendarCheck className="size-4" />
                        {t("attendance")}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={ACCION_CLASE}
                        title={t("newTask")}
                        aria-label={t("newTask")}
                        aria-expanded={tareaEn === clase.id}
                        onClick={() => setTareaEn(tareaEn === clase.id ? null : clase.id)}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Sin inscritos no hay período donde publicar: el aviso se queda en la lista, junto a la
                      clase, en vez de abrir un panel cuyo botón no podría hacer nada. */}
                  {tareaEn === clase.id && (periodosDeTarea[clase.id] ?? []).length === 0 && (
                    <p
                      role="status"
                      className="border-linea text-tinta-2 mt-3 flex items-center gap-2 border-t pt-3 text-xs"
                    >
                      <Info className="size-4 shrink-0" aria-hidden />
                      {t("errNoPeriod")}
                    </p>
                  )}

                  {publicacionesEn === clase.id && (
                    <ListaAsignacionesClase360
                      materiaId={clase.id}
                      filas={asignacionesPorClase[clase.id] ?? []}
                      entregasPorAsignacion={entregasPorAsignacion}
                    />
                  )}

                  {asistenciaEn === clase.id && (
                    <AsistenciaClase360
                      materiaId={clase.id}
                      sesiones={asistencia.sesiones[clase.id] ?? []}
                      marcas={asistencia.marcas}
                      periodos={asistencia.periodos[clase.id] ?? []}
                      puedeProgramar={puedeProgramar}
                    />
                  )}

                  {abierto === clase.id && (
                    <TablaInscritos
                      filas={inscritosPorClase[clase.id] ?? []}
                      puedeCalificar={puedeCalificar}
                      notaMinima={notaMinima360}
                    />
                  )}
                </li>
              ))}</Paginado>
            </ul>
          )}
        </CardContent>
      </Card>

      {/* `key`: abrir el panel para otra clase lo monta de cero, sin arrastrar lo escrito ni el error. */}
      {claseDeTarea && (periodosDeTarea[claseDeTarea.id] ?? []).length > 0 && (
        <FormularioTarea
          key={claseDeTarea.id}
          materiaId={claseDeTarea.id}
          nombreClase={claseDeTarea.nombre}
          periodos={periodosDeTarea[claseDeTarea.id] ?? []}
          alTerminar={() => setTareaEn(null)}
        />
      )}
    </div>
  );
}

/**
 * Los inscritos de una clase: cumplimiento, nota propuesta y nota final.
 *
 * La propuesta va al lado del campo de la nota porque es de donde el docente la
 * saca, pero no la rellena sola: la nota final puede pesar un examen o la
 * participación, y eso lo decide quien da la clase.
 */
function TablaInscritos({
  filas,
  puedeCalificar,
  notaMinima,
}: {
  filas: readonly InscritoEn360[];
  puedeCalificar: boolean;
  notaMinima: number;
}) {
  const t = useTranslations("academic.classes360");

  if (filas.length === 0) {
    return (
      <p className="text-tinta-3 border-linea mt-3 border-t pt-3 text-center text-xs">
        {t("noStudents")}
      </p>
    );
  }

  return (
    <div className="border-linea mt-3 border-t pt-3">
      <ul className="space-y-1.5">
        <Paginado como="item">{filas.map((fila) => (
          <FilaInscrito
            key={fila.id}
            fila={fila}
            puedeCalificar={puedeCalificar}
            notaMinima={notaMinima}
          />
        ))}</Paginado>
      </ul>
    </div>
  );
}

/**
 * Publicar una tarea o examen en una clase de 360, en panel lateral (docs/ux-rules.md §6–7).
 * A la vista solo lo que `publicarTarea` rechaza vacío: el título y el período. Lo demás tiene
 * un valor por defecto que sirve y va en «Más detalles», que plegado se oculta pero se envía.
 * El tipo va primero: un examen no se entrega como una tarea, así que esconde esas opciones, enseña los tipos de
 * pregunta y, al crearse, lleva a armarlas.
 */
function FormularioTarea({
  materiaId,
  nombreClase,
  periodos,
  alTerminar,
}: {
  materiaId: string;
  nombreClase: string;
  periodos: readonly PeriodoParaTarea[];
  alTerminar: () => void;
}) {
  const t = useTranslations("academic.classes360");
  const router = useRouter();
  const [tipo, setTipo] = useState<AsignacionDeClase360["tipo"]>("tarea");
  const [tipoPregunta, setTipoPregunta] = useState<TipoPregunta>("seleccion_unica");
  const esExamen = tipo === "examen";
  const [estado, enviar, enviando] = useActionState<EstadoAcademico, FormData>(
    async (previo, datos) => {
      const resultado = await publicarTarea(previo, datos);
      if (resultado.estado === "ok") {
        alTerminar();
        if (resultado.examenId) {
          router.push(`/portal/profesor/clases/${claveDeClase("g360", materiaId)}/examen/${resultado.examenId}?pregunta=${tipoPregunta}`);
        }
      }
      return resultado;
    },
    { estado: "inicial" },
  );

  const detalles = (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`t-vence-${materiaId}`}>{t("taskDue")}</Label>
        <Input id={`t-vence-${materiaId}`} name="vence" type="datetime-local" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`t-desc-${materiaId}`}>{t("taskDescription")}</Label>
        <EditorMarkdown id={`t-desc-${materiaId}`} name="descripcion" maxLength={MAXIMO_DESCRIPCION_TAREA} rows={4} />
      </div>

      {!esExamen && (
      <div className="space-y-1.5">
        <Label htmlFor={`t-url-${materiaId}`}>{t("taskResourceUrl")}</Label>
        <Input
          id={`t-url-${materiaId}`}
          name="archivo_url"
          type="url"
          placeholder="https://..."
          maxLength={500}
        />
      </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`t-peso-${materiaId}`}>{t("taskWeight")}</Label>
          <Input
            id={`t-peso-${materiaId}`}
            name="peso"
            type="number"
            min={0.01}
            max={100}
            step="0.01"
            defaultValue={1}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`t-puntos-${materiaId}`}>{t("taskMaxPoints")}</Label>
          <Input
            id={`t-puntos-${materiaId}`}
            name="puntaje_maximo"
            type="number"
            min={1}
            max={1000}
            defaultValue={100}
          />
        </div>
      </div>

      {!esExamen && (
        <>
      <OpcionesEntrega modoInicial="ambos" />

      <div className="space-y-1.5 sm:max-w-48">
        <Label htmlFor={`t-limite-${materiaId}`}>{t("taskMaxMb")}</Label>
        <Input
          id={`t-limite-${materiaId}`}
          name="limite_mb"
          type="number"
          min={1}
          max={MAXIMO_MB_ENTREGA}
          defaultValue={MAXIMO_MB_ENTREGA}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`t-instrucciones-${materiaId}`}>{t("taskRubric")}</Label>
        <Textarea
          id={`t-instrucciones-${materiaId}`}
          name="instrucciones_entrega"
          maxLength={1500}
          rows={2}
        />
      </div>

      <input type="hidden" name="permite_entregas_tardias" value="false" />
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          name="permite_entregas_tardias"
          value="true"
          defaultChecked
          className="border-input text-marca-600 focus:ring-ring size-4 rounded"
        />
        <span className="text-tinta-2 text-xs">{t("taskAllowLate")}</span>
      </label>
        </>
      )}
    </>
  );

  return (
    <SidePanelForm
      open
      onOpenChange={(abierto) => !abierto && alTerminar()}
      title={t("newTask")}
      description={nombreClase}
      icon={FileText}
      submitLabel={esExamen ? t("createExam") : t("newTask")}
      submitIcon={<Save className="size-4" />}
      pending={enviando}
      action={enviar}
      moreDetails={detalles}
    >
      <input type="hidden" name="materia" value={materiaId} />
      <input type="hidden" name="tipo" value={tipo} />

      <div role="radiogroup" aria-label={t("taskType")} className="grid grid-cols-2 gap-2">
        {(
          [
            ["tarea", t("taskTypeTask")],
            ["examen", t("taskTypeExam")],
            ["material", t("taskTypeMaterial")],
            ["anuncio", t("taskTypeAnnouncement")],
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={tipo === valor}
            onClick={() => setTipo(valor)}
            className={cn(
              "text-label min-h-11 rounded-control border px-3 text-left font-medium transition-colors",
              tipo === valor ? "border-marca-500 bg-marca-50 text-marca-700" : "border-linea-fuerte text-tinta hover:bg-muted",
            )}
          >
            {texto}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`t-titulo-${materiaId}`}>{t("taskTitle")}</Label>
        <Input id={`t-titulo-${materiaId}`} name="titulo" required maxLength={160} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`t-periodo-${materiaId}`}>{t("taskPeriod")}</Label>
        <select
          id={`t-periodo-${materiaId}`}
          name="periodo"
          required
          defaultValue={(periodos.find((p) => p.vigente) ?? periodos[0])?.id}
          className={SELECTOR}
        >
          {periodos.map((periodo) => (
            <option key={periodo.id} value={periodo.id}>
              {periodo.nombre}
            </option>
          ))}
        </select>
      </div>

      {esExamen && (
        <div className="space-y-2">
          <p className="text-label font-medium">{t("examFirst")}</p>
          <SelectorTipo valor={tipoPregunta} onElegir={setTipoPregunta} />
        </div>
      )}

      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className="text-destructive text-xs">
          {estado.estado === "nombre_vacio"
            ? t("taskTitleRequired")
            : estado.estado === "no_encontrado"
              ? t("errOwner")
              : t("errGeneric")}
        </p>
      )}
    </SidePanelForm>
  );
}

/**
 * Lista de publicaciones (tareas, exámenes, materiales y anuncios) de una clase
 * de 360, con su conteo de entregas, enlace de recurso y botón de eliminar.
 */
function ListaAsignacionesClase360({
  materiaId,
  filas,
  entregasPorAsignacion = {},
}: {
  materiaId: string;
  filas: readonly AsignacionDeClase360[];
  entregasPorAsignacion?: Record<
    string,
    readonly (EntregaPorRevisar & { enlace: string | null })[]
  >;
}) {
  const t = useTranslations("academic.classes360");
  const [abiertaId, setAbiertaId] = useState<string | null>(null);
  const [borrandoId, setBorrandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enCurso, iniciarTransicion] = useTransition();

  const etiquetaTipo = (tipo: AsignacionDeClase360["tipo"]) => {
    switch (tipo) {
      case "examen":
        return t("taskTypeExam");
      case "material":
        return t("taskTypeMaterial");
      case "anuncio":
        return t("taskTypeAnnouncement");
      default:
        return t("taskTypeTask");
    }
  };

  function eliminar(id: string) {
    setError(null);
    setBorrandoId(id);
    iniciarTransicion(async () => {
      const res = await borrarAsignacion360(id);
      if (res.estado !== "ok") {
        setError(res.estado === "no_encontrado" ? t("errOwner") : t("errGeneric"));
      }
      setBorrandoId(null);
    });
  }

  if (filas.length === 0) {
    return (
      <p className="text-tinta-3 border-linea mt-3 border-t pt-3 text-center text-xs">
        {t("noTasks")}
      </p>
    );
  }

  return (
    <div className="border-linea mt-3 space-y-2 border-t pt-3">
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
      <ul className="space-y-1.5">
        <Paginado como="item">{filas.map((fila) => {
          const evaluable = fila.tipo === "tarea" || fila.tipo === "examen";
          const entregasDeTarea = entregasPorAsignacion[fila.id] ?? [];

          return (
            <li
              key={fila.id}
              className="bg-muted/40 rounded-control space-y-2 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-medium text-tinta">
                      {fila.titulo}
                    </span>
                    <Badge className="bg-marca-500/15 text-marca-600">
                      {etiquetaTipo(fila.tipo)}
                    </Badge>
                  </div>
                  <p className="text-tinta-3 truncate text-xs">
                    {[
                      fila.periodo,
                      fila.fecha_vencimiento
                        ? `${t("taskDue")}: ${fila.fecha_vencimiento}`
                        : null,
                      evaluable
                        ? `${t("taskWeight")}: ${fila.peso} · ${t("gradeMax", { max: fila.puntaje_maximo })}`
                        : null,
                      evaluable
                        ? t("submissionsCount", { n: fila.entregas })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {fila.tipo === "examen" && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/portal/profesor/clases/${claveDeClase("g360", materiaId)}/examen/${fila.id}`}>
                        <ListChecks aria-hidden className="size-4" />
                        {t("examQuestions")}
                      </Link>
                    </Button>
                  )}

                  {evaluable && entregasDeTarea.length > 0 && (
                    <Link
                      href={`/portal/profesor/por-calificar?tarea=${fila.id}`}
                      className="inline-flex h-7 items-center gap-1 px-2 text-xs font-medium text-marca-700 hover:underline"
                    >
                      <GraduationCap className="size-4" />
                      {t("submissionsCount", { n: entregasDeTarea.length })}
                    </Link>
                  )}

                  {fila.archivo_url && (
                    <a
                      href={fila.archivo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-marca-700 inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    >
                      <ExternalLink className="size-4" />
                      {t("openFile")}
                    </a>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={enCurso && borrandoId === fila.id}
                    title={t("deleteTask")}
                    aria-label={t("deleteTask")}
                    onClick={() => eliminar(fila.id)}
                  >
                    {enCurso && borrandoId === fila.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                </div>
              </div>

            </li>
          );
        })}</Paginado>
      </ul>
    </div>
  );
}

/** Botón de la barra de acciones de una clase: apilado y táctil en el teléfono, en línea desde sm. */
const ACCION_CLASE =
  "h-auto min-h-11 w-full min-w-0 flex-col gap-1 px-1 py-1.5 text-xs leading-tight whitespace-normal sm:h-8 sm:min-h-0 sm:w-auto sm:flex-row sm:gap-2 sm:px-3 sm:text-sm sm:whitespace-nowrap";
