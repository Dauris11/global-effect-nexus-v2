import type { Metadata } from "next";
import { AlertCircle, GanttChartSquare, ShieldAlert } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { NextIntlClientProvider } from "next-intl";

import { Calendario } from "@/components/calendario/calendario";
import { FiltrosLineaTiempo } from "@/components/linea-tiempo/filtros-linea-tiempo";
import { SelectorVistaTiempo } from "@/components/linea-tiempo/selector-vista";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { GanttBase } from "@/components/ui/gantt-base";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { esVistaCalendario } from "@/lib/calendario";
import { claveDia, claveMes } from "@/lib/fechas";
import {
  esIncoherente,
  tramoDe,
  type BarraTiempo,
  type SeccionTiempo,
} from "@/lib/linea-tiempo";
import { ALERTA_RIESGO } from "@/lib/paleta";
import { usuarioTieneAlgunPermiso, usuarioTienePermiso } from "@/lib/rbac";
import { moverBarra } from "@/server/calendario/acciones-gantt";
import { entradasDelCalendario } from "@/server/calendario/entradas";
import {
  esFamilia,
  familiaAcademico,
  familiaClases360,
  familiaOperaciones,
  familiaTareas,
  hoyEnLaBase,
  periodosDelGantt,
  TRAMO_ABIERTO,
  ventanaDelGantt,
  type Barra,
  type Familia,
} from "@/server/calendario/gantt";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CERRADAS = ["completado", "completada", "finalizado", "inactiva", "aprobada"];

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "calendar" });

  return { title: t("gantt.title") };
}

/**
 * Línea de tiempo general de las cuatro familias: qué corre a la vez.
 *
 * Quien lleva `operaciones.escribir` mueve y estira proyectos y tareas, y quien
 * lleva `academico.escribir` mueve períodos, arrastrando la barra. Lo demás es
 * de lectura: las materias heredan las fechas de su período, las clases de 360
 * se deducen de sus inscritos y las entregas viven en el aula.
 *
 * QUIÉN ENTRA. Junta datos académicos y de operaciones, así que basta con
 * alguno de `operaciones.leer`, `academico.escribir` o `calificaciones.registrar`.
 * `academico.leer` a secas no vale: lo tiene el estudiante, y esto enseña la
 * carga de trabajo de toda la institución. Cada familia se dibuja solo si su
 * permiso está.
 */
export default async function PaginaGantt({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string; tramo?: string; f?: string | string[]; vista?: string; mes?: string }>;
}) {
  const { locale } = await params;
  const { periodo, tramo, f, vista, mes: mesPedido } = await searchParams;

  const usuario = await requerirUsuario();
  const t = await getTranslations({ locale, namespace: "calendar" });

  if (
    !usuarioTieneAlgunPermiso(usuario, [
      "operaciones.leer",
      "academico.escribir",
      "calificaciones.registrar",
    ])
  ) {
    return (
      <EmptyState icon={ShieldAlert} title={t("gantt.forbidden")} className="mx-auto max-w-2xl" readOnly />
    );
  }

  const etiquetasVista = { dia: t("gantt.viewDay"), semana: t("gantt.viewWeek"), gantt: t("gantt.viewTimeline") };

  /*
   * Día y Semana: el calendario de la persona con las horas en vertical (sus tareas, actividades,
   * reuniones y eventos), el mismo de `/calendario`. Cualquier vista del calendario (también mes o
   * lista, si la elige dentro) se queda aquí; sin `vista` se dibuja el Gantt.
   */
  if (esVistaCalendario(vista)) {
    const mes = /^\d{4}-\d{2}$/.test(mesPedido ?? "") ? mesPedido! : claveMes();
    const [entradas, mensajes] = await Promise.all([entradasDelCalendario(usuario, mes), mensajesCliente(["calendar"])]);

    return (
      <div className="animate-entrada space-y-5">
        <PageHeader title={t("gantt.title")} />
        <SelectorVistaTiempo actual={vista === "semana" ? "semana" : vista === "dia" ? "dia" : "gantt"} etiquetas={etiquetasVista} />
        <NextIntlClientProvider messages={mensajes}>
          <Calendario
            entradas={entradas}
            mes={mes}
            vista={vista}
            hoy={claveDia()}
            puedeCrear={usuarioTienePermiso(usuario, "operaciones.escribir")}
          />
        </NextIntlClientProvider>
      </div>
    );
  }

  const veAcademico = usuarioTieneAlgunPermiso(usuario, [
    "academico.escribir",
    "calificaciones.registrar",
  ]);
  const veOperaciones = usuarioTienePermiso(usuario, "operaciones.leer");
  const mueveOperaciones = usuarioTienePermiso(usuario, "operaciones.escribir");
  const mueveAcademico = usuarioTienePermiso(usuario, "academico.escribir");

  const permitidas: Familia[] = [
    ...(veAcademico ? (["academico", "tareas", "clases360"] as Familia[]) : []),
    ...(veOperaciones ? (["operaciones"] as Familia[]) : []),
  ];

  // Sin marcar nada se dibujan todas: la primera visita tiene que decir algo.
  const pedidas = (Array.isArray(f) ? f : f ? [f] : []).filter(esFamilia);
  const elegidas = pedidas.filter((familia) => permitidas.includes(familia));
  const familias = elegidas.length > 0 ? elegidas : permitidas;

  const todo = tramo === "todo";
  const periodoId = UUID.test(periodo ?? "") ? periodo! : null;

  const [ventana, periodos, hoy] = await Promise.all([
    ventanaDelGantt(periodoId),
    periodosDelGantt(),
    hoyEnLaBase(),
  ]);

  // En "todo" se piden los límites abiertos y el tramo se ajusta a lo que salga:
  // no hay ninguna ventana inventada.
  const desde = todo ? TRAMO_ABIERTO.desde : (ventana?.inicio ?? TRAMO_ABIERTO.desde);
  const hasta = todo ? TRAMO_ABIERTO.hasta : (ventana?.fin ?? TRAMO_ABIERTO.hasta);

  const periodoEfectivo = todo ? null : (ventana?.periodo_id ?? null);
  const vacio = { barras: [] as Barra[], sinFechas: 0 };
  const [academico, tareas, operaciones, clases360] = await Promise.all([
    familias.includes("academico") ? familiaAcademico(desde, hasta) : vacio,
    familias.includes("tareas") ? familiaTareas(desde, hasta, periodoEfectivo) : vacio,
    familias.includes("operaciones") ? familiaOperaciones(desde, hasta, { usuarioId: usuario.id, puedeTodo: mueveOperaciones }) : vacio,
    familias.includes("clases360") ? familiaClases360(desde, hasta) : vacio,
  ]);

  const origen = { academico, tareas, operaciones, clases360 };
  const sinFechas =
    academico.sinFechas + tareas.sinFechas + operaciones.sinFechas + clases360.sinFechas;
  let incoherentes = 0;

  /** De la fila de la base a la barra que dibuja el componente compartido. */
  const aBarra = (b: Barra, familia: Familia): BarraTiempo => {
    const editable =
      (b.clase === "periodo" && mueveAcademico) ||
      (familia === "operaciones" && mueveOperaciones);

    return {
      id: b.id,
      // `tarea` existe en dos familias: la de entregas no se mueve desde aquí.
      clase: familia === "tareas" ? `asignacion_${b.clase}` : b.clase,
      claseEtiqueta: t(`gantt.kind.${b.clase}` as never),
      titulo: b.titulo,
      grupo: b.grupo,
      inicio: b.inicio,
      fin: b.fin,
      detalle: b.clase === "tarea" ? null : b.detalle,
      editable,
      dependenciasIds: b.dependencias_ids,
      progreso: b.clase === "proyecto" ? parseInt(b.detalle ?? "0", 10) : undefined,
      estado: familia === "operaciones" ? b.estado : null,
      prioridad: b.clase === "tarea" ? b.detalle : null,
      tono: CERRADAS.includes(b.estado)
        ? "apagado"
        : b.clase === "periodo"
          ? "oscuro"
          : b.clase === "examen"
            ? "tinta"
            : "marca",
    };
  };

  const secciones: SeccionTiempo[] = (
    ["academico", "tareas", "operaciones", "clases360"] as const
  )
    .filter((familia) => familias.includes(familia))
    .map((familia) => {
      const barras = origen[familia].barras.flatMap((b) => {
        if (esIncoherente(b)) {
          incoherentes += 1;
          return [];
        }
        return [aBarra(b, familia)];
      });
      return { clave: familia, titulo: t(`gantt.family.${familia}`), barras };
    });

  const rango = tramoDe(
    secciones.flatMap((s) => s.barras),
    hoy,
  );

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader title={t("gantt.title")} />
      <SelectorVistaTiempo actual="gantt" etiquetas={etiquetasVista} />

      <FiltrosLineaTiempo
        periodos={periodos.map((p) => ({ id: p.id, nombre: p.nombre }))}
        periodoActual={ventana?.periodo_id ?? ""}
        todo={todo}
        familias={permitidas.map((clave) => ({
          clave,
          etiqueta: t(`gantt.family.${clave}`),
        }))}
        activas={familias}
        etiquetaPeriodo={t("gantt.span")}
        etiquetaTodo={t("gantt.spanAll")}
        etiquetaFamilias={t("gantt.families")}
      />

      {!rango ? (
        <EmptyState
          icon={GanttChartSquare}
          title={todo ? t("gantt.nothing") : t("gantt.empty")}
          description={todo ? t("gantt.nothingHint") : t("gantt.emptyHint")}
          // Sin nada que dibujar, lo siguiente es darle fechas a algo: los proyectos son lo que
          // cualquiera con acceso a esta vista puede crear o fechar.
          action={
            <Button asChild variant="outline">
              <Link href={todo ? "/proyectos/tablero" : "/proyectos/linea-de-tiempo?tramo=todo"}>
                {todo ? t("gantt.goToProjects") : t("gantt.seeAll")}
              </Link>
            </Button>
          }
        />
      ) : (
        <GanttBase
          secciones={secciones}
          inicio={rango.inicio}
          fin={rango.fin}
          hoy={hoy}
          alMover={mueveOperaciones || mueveAcademico ? moverBarra : undefined}
        />
      )}

      {/* Datos incompletos: se dicen con palabras, no se dan por inexistentes. */}
      {(sinFechas > 0 || incoherentes > 0) && (
        <div className="space-y-2">
          {sinFechas > 0 && (
            <p className={ALERTA_RIESGO.contenedor}>
              <AlertCircle className={ALERTA_RIESGO.icono} />
              <span className={ALERTA_RIESGO.texto}>
                {t("gantt.noDates", { count: sinFechas })}
              </span>
            </p>
          )}
          {incoherentes > 0 && (
            <p className={ALERTA_RIESGO.contenedor}>
              <AlertCircle className={ALERTA_RIESGO.icono} />
              <span className={ALERTA_RIESGO.texto}>
                {t("gantt.inverted", { count: incoherentes })}
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
