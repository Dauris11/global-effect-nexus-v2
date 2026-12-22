"use client";

import { useActionState, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  Plus,
  Save,
  Users,
} from "@/components/ui/icon";
import { useLocale, useTranslations } from "next-intl";

import { AccionesFila } from "@/components/academico/acciones-fila";
import { CifraAcademica } from "@/components/academico/cifra";
import { GraficaAnillo, GraficaBarras } from "@/components/dashboard/graficas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/i18n/routing";
import { fechaCorta } from "@/lib/fechas";
import {
  ALERTA_RIESGO,
  ANIMACION,
  AZUL,
  AZUL_OSCURO,
  AZUL_SUAVE,
  CUADRO,
  VACIO,
} from "@/lib/paleta";
import { cn } from "@/lib/utils";
import {
  eliminarPeriodo,
  guardarPeriodo,
  type EstadoCatalogo,
} from "@/server/academico/acciones";
import type { PeriodoGestionado } from "@/server/academico/consultas";

import { Paginado } from "@/components/app/paginado";
/**
 * Los períodos de la Fundación: crear un cuatrimestre, abrirlo y cerrarlo.
 *
 * Es la primera pantalla del módulo académico en el orden real de uso. Sin una
 * fila aquí no hay dónde colgar una materia ni una matrícula, y por
 * eso el estado vacío no dice "no hay nada" sino qué se desbloquea al crear el
 * primero.
 *
 * LO QUE ESTA PANTALLA HACE Y NINGUNA OTRA: avisar cuando el estado y las
 * fechas se contradicen. Un período marcado `activo` cuyas fechas ya pasaron
 * sigue recibiendo notas como si fuera el cuatrimestre en curso, y uno
 * `planificado` que ya empezó las manda al cuatrimestre anterior. Los dos casos
 * son invisibles mirando una lista de fechas —hay que restar mentalmente contra
 * hoy en cada fila— y los dos ensucian el historial de forma que cuesta
 * deshacer. Se avisan con el peso más alto de la marca, sin color de alarma.
 *
 * Quien mira sin `academico.escribir` ve exactamente lo mismo, sin botones:
 * `puedeEscribir` llega ya resuelto del servidor y las acciones lo vuelven a
 * comprobar antes de escribir.
 */
export function GestionPeriodos({
  modo = "gestion",
  periodos,
  puedeEscribir,
}: {
  periodos: readonly PeriodoGestionado[];
  puedeEscribir: boolean;
  /** `reporte`: solo las cifras y gráficas (viven en /reportes/academico); `gestion`: la pantalla de trabajo, sin ellas. */
  modo?: "gestion" | "reporte";
}) {
  const t = useTranslations("academic");
  const [editando, setEditando] = useState<string | null>(null);
  const [filtroEstado, setFiltroEstado] = useState<"todos" | "activo" | "planificado" | "completado">("todos");

  const activos = periodos.filter((p) => p.estado === "activo").length;
  const planificados = periodos.filter((p) => p.estado === "planificado").length;
  const completados = periodos.filter((p) => p.estado === "completado").length;

  const serieEstado = [
    { nombre: t("termStatus.activo"), valor: activos, color: AZUL },
    { nombre: t("termStatus.planificado"), valor: planificados, color: AZUL_SUAVE },
    { nombre: t("termStatus.completado"), valor: completados, color: AZUL_OSCURO },
  ];

  const serieMatriculas = [...periodos]
    .map((p) => ({
      nombre: p.nombre.length > 18 ? `${p.nombre.slice(0, 17)}…` : p.nombre,
      valor: p.inscripciones + p.inscripciones_360,
      color: p.estado === "activo" ? AZUL_OSCURO : AZUL,
    }))
    .filter((f) => f.valor > 0)
    .slice(0, 6);

  const visibles = periodos.filter((p) =>
    filtroEstado === "todos" ? true : p.estado === filtroEstado,
  );

  const resumen = (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <CifraAcademica
          valor={periodos.length}
          etiqueta={t("terms.stats.total")}
          icono={CalendarRange}
        />
        <CifraAcademica
          valor={activos}
          etiqueta={t("terms.stats.active")}
          icono={CheckCircle2}
          acento
        />
        <CifraAcademica
          valor={planificados}
          etiqueta={t("terms.stats.planned")}
          icono={Clock}
        />
        <CifraAcademica
          valor={completados}
          etiqueta={t("terms.stats.done")}
          icono={GraduationCap}
        />
      </div>

      {periodos.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">{t("terms.chartStatusTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid items-center gap-3 sm:grid-cols-2">
                <GraficaAnillo
                  datos={serieEstado}
                  total={periodos.length}
                  etiquetaTotal=""
                  vacio={t("terms.chartEmpty")}
                />
                <ul className="divide-y divide-linea">
                  <Paginado como="item">{serieEstado.map((fila) => (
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

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">{t("terms.chartEnrollmentsTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <GraficaBarras datos={serieMatriculas} vacio={t("terms.chartEmpty")} />
            </CardContent>
          </Card>
        </div>
      )}

    </>
  );
  if (modo === "reporte") return <div className="space-y-5">{resumen}</div>;

  return (
    <div className={cn("space-y-5", ANIMACION.entrada)}>
      <Card>
        <CardContent className="pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <CardTitle>
              <CalendarDays className="size-4" />
              {t("terms.title")}
              <Badge className="ml-1 bg-marca-500/15 text-marca-600">
                {visibles.length}
              </Badge>
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "todos", label: t("terms.filterAll"), count: periodos.length },
                  { id: "activo", label: t("termStatus.activo"), count: activos },
                  { id: "planificado", label: t("termStatus.planificado"), count: planificados },
                  { id: "completado", label: t("termStatus.completado"), count: completados },
                ] as const
              ).map((chip) => {
                const activo = filtroEstado === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFiltroEstado(chip.id)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
                      activo
                        ? "border-marca-500 bg-marca-50 text-marca-700"
                        : "border-linea bg-card text-tinta-2 hover:bg-muted/50",
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="tabular-nums opacity-75">{chip.count}</span>
                  </button>
                );
              })}

              {puedeEscribir && editando !== "nuevo" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setEditando("nuevo")}
                >
                  <Plus className="size-4" />
                  {t("terms.new")}
                </Button>
              )}
            </div>
          </div>

          {editando === "nuevo" && (
            <FormularioPeriodo alTerminar={() => setEditando(null)} />
          )}

          {visibles.length === 0 ? (
            <div className={VACIO.contenedor}>
              <span className={VACIO.icono}>
                <CalendarDays className="size-6" />
              </span>
              <p className={VACIO.titulo}>{t("terms.empty")}</p>
            </div>
          ) : (
            <ul className="mt-3 divide-y">
              <Paginado como="item">{visibles.map((periodo) => (
                <li key={periodo.id} className="group py-3">
                  {editando === periodo.id ? (
                    <FormularioPeriodo
                      periodo={periodo}
                      alTerminar={() => setEditando(null)}
                    />
                  ) : (
                    <FilaPeriodo
                      periodo={periodo}
                      puedeEscribir={puedeEscribir}
                      alEditar={() => setEditando(periodo.id)}
                    />
                  )}
                </li>
              ))}</Paginado>
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Estado de error de `guardarPeriodo` → clave del mensaje en `academic`. */
const CLAVE_ERROR_PERIODO: Partial<Record<EstadoCatalogo["estado"], string>> = {
  nombre_vacio: "newTerm.nameRequired",
  fechas_faltan: "newTerm.datesRequired",
  fin_antes_de_inicio: "newTerm.endBeforeStart",
  tipo_invalido: "newTerm.invalidType",
  anio_distinto: "newTerm.differentYear",
  traslape: "newTerm.overlap",
  demasiados_en_anio: "newTerm.tooManyInYear",
  duplicado: "newTerm.duplicate",
};

/** Un período: fechas, estado, lo que cuelga de él y sus incoherencias. */
function FilaPeriodo({
  periodo,
  puedeEscribir,
  alEditar,
}: {
  periodo: PeriodoGestionado;
  puedeEscribir: boolean;
  alEditar: () => void;
}) {
  const t = useTranslations("academic");
  const idioma = useLocale() as Locale;

  /*
   * Las dos incoherencias que la pantalla existe para cazar. Se comparan las
   * banderas que trajo la consulta —calculadas con `(now() AT TIME ZONE 'America/Santo_Domingo')::date` en la base—
   * y no `new Date()`: el reloj del dispositivo de quien mira no puede decidir
   * qué cuatrimestre está en curso.
   */
  const cerroTarde = periodo.estado === "activo" && periodo.ya_termino;
  const abrioTarde = periodo.estado === "planificado" && periodo.ya_empezo;

  return (
    <div className="flex flex-wrap items-start gap-3">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-control transition-transform duration-150 group-hover:scale-110",
          periodo.en_curso ? CUADRO.fuerte : CUADRO.marca,
        )}
      >
        <CalendarDays className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-medium">{periodo.nombre}</p>

          {periodo.en_curso && (
            <Badge className="bg-marca-700 text-white">
              {t("terms.inProgress")}
            </Badge>
          )}
        </div>

        <p className="text-muted-foreground truncate text-xs">
          {fechaCorta(periodo.fecha_inicio, idioma)} —{" "}
          {fechaCorta(periodo.fecha_fin, idioma)} ·{" "}
          {t(periodo.tipo === "semestre" ? "termKind.semester" : "termKind.quarter")}
        </p>

        {/* Lo que cuelga: es la cifra que decide si el período se puede borrar
            o si lo que toca es cerrarlo. */}
        <p className="text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          <span className="inline-flex items-center gap-1">
            <BookOpen className="size-4" />
            {t("terms.counts.subjects")}: <b>{periodo.materias}</b>
          </span>
          <span className="inline-flex items-center gap-1">
            <GraduationCap className="size-4" />
            {t("terms.counts.enrollments360")}: <b>{periodo.inscripciones_360}</b>
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-4" />
            {t("terms.counts.enrollments")}: <b>{periodo.inscripciones}</b>
          </span>
          {periodo.clases_requeridas > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-marca-700">
              {t("terms.counts.requiredClasses", { count: periodo.clases_requeridas })}
            </span>
          )}
        </p>

        {(cerroTarde || abrioTarde) && (
          <p className={cn(ALERTA_RIESGO.contenedor, "mt-2")}>
            <AlertCircle className={ALERTA_RIESGO.icono} />
            <span className={ALERTA_RIESGO.texto}>
              {cerroTarde ? t("terms.mismatchEnded") : t("terms.mismatchStarted")}
            </span>
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {periodo.no_se_dara && (
          <Badge variant="outline" className="border-status-warning-bd bg-status-warning-bg text-status-warning-fg">
            {t("term.notOfferedBadge")}
          </Badge>
        )}
        <Badge
          className={cn(
            "shrink-0",
            periodo.estado === "activo"
              ? "bg-marca-500/15 text-marca-700"
              : periodo.estado === "completado"
                ? "bg-linea text-tinta-2"
                : "bg-muted text-tinta-2",
          )}
        >
          {t(`termStatus.${periodo.estado}` as never)}
        </Badge>
      </div>

      {puedeEscribir && (
        <AccionesFila
          id={periodo.id}
          nombre={periodo.nombre}
          alEditar={alEditar}
          eliminar={eliminarPeriodo}
        />
      )}
    </div>
  );
}

/** Alta y edición. Sin `periodo`, es un alta. */
function FormularioPeriodo({
  periodo,
  alTerminar,
}: {
  periodo?: PeriodoGestionado;
  alTerminar: () => void;
}) {
  const t = useTranslations("academic");
  const [estado, enviar, enviando] = useActionState<EstadoCatalogo, FormData>(
    async (previo, datos) => {
      const resultado = await guardarPeriodo(previo, datos);
      if (resultado.estado === "ok") alTerminar();
      return resultado;
    },
    { estado: "inicial" },
  );

  const clave = periodo?.id ?? "nuevo";

  return (
    <form action={enviar} className="space-y-3 border-t pt-3 first:border-t-0">
      <div>
        <p className="text-sm font-semibold">
          {periodo ? t("editTerm.title") : t("newTerm.title")}
        </p>
      </div>

      <input type="hidden" name="id" value={periodo?.id ?? ""} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1.5">
          <Label htmlFor={`p-nombre-${clave}`}>{t("term.name")}</Label>
          <Input
            id={`p-nombre-${clave}`}
            name="nombre"
            defaultValue={periodo?.nombre}
            placeholder="2026-I"
            required
            maxLength={60}
          />
        </div>

        {/* Solo hay cuatrimestres: el tipo no se elige, pero el servidor lo pide. */}
        <input type="hidden" name="tipo" value="cuatrimestre" />

        <div className="space-y-1.5">
          <Label htmlFor={`p-inicio-${clave}`}>{t("term.start")}</Label>
          <Input
            id={`p-inicio-${clave}`}
            name="inicio"
            type="date"
            defaultValue={periodo?.fecha_inicio ?? ""}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`p-fin-${clave}`}>{t("term.end")}</Label>
          <Input
            id={`p-fin-${clave}`}
            name="fin"
            type="date"
            defaultValue={periodo?.fecha_fin ?? ""}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`p-estado-${clave}`}>{t("term.status")}</Label>
          <select
            id={`p-estado-${clave}`}
            name="estado"
            defaultValue={periodo?.estado ?? "planificado"}
            className="campo w-full"
          >
            {(["planificado", "activo", "completado"] as const).map((valor) => (
              <option key={valor} value={valor}>
                {t(`termStatus.${valor}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`p-clases-${clave}`}>{t("term.requiredClasses")}</Label>
          <Input
            id={`p-clases-${clave}`}
            name="clases_requeridas"
            type="number"
            min={0}
            max={20}
            defaultValue={periodo?.clases_requeridas ?? 0}
          />
          <p className="text-muted-foreground text-xs">{t("term.requiredClassesHint")}</p>
        </div>
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-tinta">
        <input type="hidden" name="no_se_dara" value="false" />
        <input
          type="checkbox"
          name="no_se_dara"
          value="true"
          defaultChecked={Boolean(periodo?.no_se_dara)}
          className="size-4 rounded border-linea-fuerte accent-marca-500"
        />
        <span>{t("term.notOffered")}</span>
      </label>

      {estado.estado !== "inicial" && estado.estado !== "ok" && (
        <p role="alert" className={ALERTA_RIESGO.contenedor}>
          <AlertCircle className={ALERTA_RIESGO.icono} />
          <span className={ALERTA_RIESGO.texto}>
            {t(CLAVE_ERROR_PERIODO[estado.estado] ?? "newTerm.error")}
          </span>
        </p>
      )}

      <div className="flex items-center gap-2">
        <Button
          type="submit"
          size="sm"
          cargando={enviando}
        >
          {enviando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {enviando
            ? periodo
              ? t("rowActions.saving")
              : t("newTerm.creating")
            : periodo
              ? t("rowActions.save")
              : t("newTerm.create")}
        </Button>

        <Button type="button" variant="ghost" size="sm" onClick={alTerminar}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
