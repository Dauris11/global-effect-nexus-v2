import { becadosPorCarrera, becadosPorUniversidad, cifrasDeBecados } from "@/server/reportes/estudiantes";
import { becadosPorPatrocinador, cifrasDePatrocinio, coberturaPorUniversidad, patrocinadoresPorEstado, patrocinioPorTipo, patrociniosConFin, patrociniosDeNoActivos } from "@/server/reportes/patrocinadores";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { cifrasDeOperaciones, proyectosParaReporte, proyectosPorEstado, tareasPorEstado } from "@/server/reportes/consultas";

import { detalleMateriaPeriodo, materiasPorPeriodo, type OrigenReporte } from "@/server/reportes/materias";

import mensajes from "../../../../messages/es.json";
import { nombreSeguro, type Documento } from "../documento";

/**
 * Los reportes como documento (ronda 4, R3): la versión para imprimir o mandar a la junta. Salen de las MISMAS
 * consultas que la pantalla, así el PDF y lo que se ve no se descuadran. Llevan las cifras y la tabla de cada
 * gráfica, que es lo que se lee en papel (la gráfica se queda en la pantalla).
 */

const SIN_DATO = "Sin asignar";

const ESTADO_PROYECTO: Record<string, string> = { planificacion: "Planificación", en_curso: "En curso", completado: "Completado", pausado: "Pausado", cancelado: "Cancelado" };
const ESTADO_TAREA: Record<string, string> = { por_hacer: "Por hacer", en_progreso: "En progreso", en_revision: "En revisión", completada: "Completada", cancelada: "Cancelada", bloqueada: "Bloqueada" };

/** Un estado nuevo que no esté en los mapas sale legible, no como clave. */
const legible = (mapa: Record<string, string>, v: string) => mapa[v] ?? v.charAt(0).toUpperCase() + v.slice(1).replaceAll("_", " ");

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)} %` : "—");

export async function documentoReporteEstudiantes(): Promise<Documento> {
  const [cifras, universidades, carreras] = await Promise.all([cifrasDeBecados(), becadosPorUniversidad(), becadosPorCarrera()]);

  return {
    titulo: "Reporte de estudiantes",
    subtitulo: `${cifras.activos} becados activos`,
    bloques: [
      {
        tipo: "datos",
        filas: [
          ["Becados activos", cifras.activos],
          ["Becados en riesgo", cifras.enRiesgo],
          ["En prueba académica", cifras.enPrueba],
          ["Becados solo por la Fundación", cifras.sinPatrocinador],
        ],
      },
      { tipo: "seccion", titulo: "Becados por universidad" },
      { tipo: "tabla", nombreHoja: "Por universidad", columnas: ["Universidad", "Becados", "% del total"], alinear: ["l", "r", "r"], filas: universidades.map((u) => [u.nombre || SIN_DATO, u.valor, pct(u.valor, cifras.activos)]) },
      { tipo: "seccion", titulo: "Becados por carrera" },
      { tipo: "tabla", nombreHoja: "Por carrera", columnas: ["Carrera", "Becados", "% del total"], alinear: ["l", "r", "r"], filas: carreras.map((c) => [c.nombre || SIN_DATO, c.valor, pct(c.valor, cifras.activos)]) },
    ],
    nombreArchivo: "reporte-estudiantes",
  };
}

export async function documentoReportePatrocinadores(): Promise<Documento> {
  const [cifras, porPatrocinador, tipos, estados, universidades, conFin, fuera] = await Promise.all([
    cifrasDePatrocinio(),
    becadosPorPatrocinador(),
    patrocinioPorTipo(),
    patrocinadoresPorEstado(),
    coberturaPorUniversidad(),
    patrociniosConFin(),
    patrociniosDeNoActivos(),
  ]);
  const textos = mensajes.reports.sponsors;

  return {
    titulo: "Reporte de patrocinadores",
    subtitulo: `${cifras.activos} patrocinadores activos`,
    bloques: [
      {
        tipo: "datos",
        filas: [
          ["Patrocinadores activos", cifras.activos],
          ["Con becados", cifras.conBecados],
          ["Becados con patrocinador", cifras.becadosPatrocinados],
          ["Becados solo por la Fundación", cifras.soloFundacion],
          [textos.coverage, pct(cifras.becadosPatrocinados, cifras.becadosPatrocinados + cifras.soloFundacion)],
          [textos.endingSoon, conFin.filter((f) => f.situacion !== "vigente").length],
        ],
      },
      { tipo: "seccion", titulo: "Becados por patrocinador" },
      { tipo: "tabla", nombreHoja: "Por patrocinador", columnas: ["Patrocinador", "Becados"], alinear: ["l", "r"], filas: porPatrocinador.map((p) => [p.nombre, p.valor]) },
      { tipo: "seccion", titulo: textos.byType },
      { tipo: "tabla", nombreHoja: "Por tipo", columnas: ["Tipo", "Patrocinadores", "Con becados", "Becados"], alinear: ["l", "r", "r", "r"], filas: tipos.map((x) => [mensajes.sponsors.type[x.tipo], x.patrocinadores, x.conBecados, x.becados]) },
      { tipo: "seccion", titulo: textos.byStatus },
      { tipo: "tabla", nombreHoja: "Por estado", columnas: ["Estado", "Patrocinadores"], alinear: ["l", "r"], filas: estados.map((x) => [legible(mensajes.sponsors.state, x.estado), x.total]) },
      { tipo: "seccion", titulo: textos.byUniversity },
      {
        tipo: "tabla",
        nombreHoja: "Cobertura",
        columnas: ["Universidad", "Becados", textos.sponsored, textos.foundation, textos.coverage],
        alinear: ["l", "r", "r", "r", "r"],
        filas: universidades.map((u) => [u.nombre || SIN_DATO, u.becados, u.conPatrocinador, u.becados - u.conPatrocinador, pct(u.conPatrocinador, u.becados)]),
      },
      { tipo: "seccion", titulo: textos.withEnd },
      { tipo: "tabla", nombreHoja: "Con fecha de término", columnas: [textos.scholar, textos.sponsor, textos.ends, textos.situation], filas: conFin.map((f) => [f.estudiante, f.patrocinador, fechaDdMmYyyy(f.termina), textos.ending[f.situacion]]) },
      ...(fuera.length > 0
        ? ([
            { tipo: "seccion", titulo: textos.notActive },
            { tipo: "tabla", nombreHoja: "No activos", columnas: [textos.student, "Estado", textos.sponsor], filas: fuera.map((f) => [f.estudiante, legible(mensajes.estados as unknown as Record<string, string>, f.estado), f.patrocinador]) },
          ] satisfies Documento["bloques"])
        : []),
    ],
    nombreArchivo: "reporte-patrocinadores",
  };
}

export async function documentoReporteOperaciones(): Promise<Documento> {
  const [cifras, proyectos, porEstado, tareas] = await Promise.all([cifrasDeOperaciones(), proyectosParaReporte(), proyectosPorEstado(), tareasPorEstado()]);

  return {
    titulo: "Reporte de operaciones",
    subtitulo: `${cifras.proyectos} proyectos · ${cifras.tareas_abiertas} tareas abiertas`,
    horizontal: true,
    bloques: [
      {
        tipo: "datos",
        filas: [
          ["Proyectos", cifras.proyectos],
          ["En curso", cifras.en_curso],
          ["Completados", cifras.completados],
          ["Tareas abiertas", cifras.tareas_abiertas],
        ],
      },
      { tipo: "seccion", titulo: "Avance por proyecto" },
      {
        tipo: "tabla",
        nombreHoja: "Proyectos",
        columnas: ["Proyecto", "Estado", "Tareas", "Hechas", "Avance"],
        alinear: ["l", "l", "r", "r", "r"],
        filas: proyectos.map((p) => [p.repetido && p.inicio ? `${p.nombre} · inicia ${p.inicio.split("-").reverse().join("/")}` : p.nombre, legible(ESTADO_PROYECTO, p.estado), p.tareas, p.hechas, pct(p.hechas, p.tareas)]),
      },
      { tipo: "seccion", titulo: "Proyectos por estado" },
      { tipo: "tabla", nombreHoja: "Proyectos por estado", columnas: ["Estado", "Proyectos"], alinear: ["l", "r"], filas: porEstado.map((e) => [legible(ESTADO_PROYECTO, e.estado), e.total]) },
      { tipo: "seccion", titulo: "Tareas por estado" },
      { tipo: "tabla", nombreHoja: "Tareas por estado", columnas: ["Estado", "Tareas"], alinear: ["l", "r"], filas: tareas.map((e) => [legible(ESTADO_TAREA, e.estado), e.total]) },
    ],
    nombreArchivo: "reporte-operaciones",
  };
}

const ORIGEN_MATERIA = { universidad: "Universitaria", g360: "Global Effect 360" } as const;
const MARCA_MATERIA = { presente: "P", tarde: "T", ausente: "A" } as const;
const ESTADO_INSCRIPCION: Record<string, string> = { activa: "Activa", cursando: "Cursando", retirada: "Retirada", aprobada: "Aprobada", reprobada: "Reprobada" };
const conPct = (v: number | null) => (v === null ? "—" : `${v} %`);

/** Reportes › Materias en papel: cada materia en cada período (solo administración: sin filtro por docente). */
export async function documentoReporteMaterias(periodoId: string | null): Promise<Documento> {
  const filas = await materiasPorPeriodo({ periodoId, docenteId: null });

  return {
    titulo: "Reporte por materia y período",
    subtitulo: periodoId && filas[0] ? `Período ${filas[0].periodo}` : "Todos los períodos",
    horizontal: true,
    nombreArchivo: "reporte-materias",
    bloques: [
      {
        tipo: "tabla",
        nombreHoja: "Materias",
        columnas: ["Materia", "Tipo", "Período", "Docente", "Inscritos", "Retirados", "Promedio", "Aprobados", "Reprobados", "Clases dadas", "Asistencia"],
        alinear: ["l", "l", "l", "l", "r", "r", "r", "r", "r", "r", "r"],
        filas: filas.map((f) => [
          f.materia,
          ORIGEN_MATERIA[f.origen],
          f.periodo,
          f.docente ?? SIN_DATO,
          f.inscritos,
          f.retirados,
          f.promedio ?? "—",
          f.aprobados,
          f.reprobados,
          f.sesiones,
          conPct(f.asistencia),
        ]),
      },
    ],
  };
}

/** La lista de una materia en un período con la marca de cada día (P presente, T tarde, A ausente). */
export async function documentoAsistenciaMateria(origen: OrigenReporte, materiaId: string, periodoId: string): Promise<Documento | null> {
  const d = await detalleMateriaPeriodo(origen, materiaId, periodoId, null);

  if (!d) return null;

  const dias = d.sesiones.map((s) => s.fecha.slice(5).split("-").reverse().join("/"));

  return {
    titulo: d.materia,
    subtitulo: [`Período ${d.periodo}`, ORIGEN_MATERIA[d.origen], d.docente].filter(Boolean).join(" · "),
    horizontal: true,
    nombreArchivo: nombreSeguro(`asistencia-${d.materia}-${d.periodo}`),
    bloques: [
      { tipo: "parrafo", texto: "P = presente · T = tarde · A = ausente · vacío = sin marcar" },
      {
        tipo: "tabla",
        nombreHoja: "Asistencia",
        columnas: ["Estudiante", "Estado", "Nota", "Asistencia", "Ausencias", ...dias],
        alinear: ["l", "l", "r", "r", "r", ...dias.map(() => "c" as const)],
        filas: d.estudiantes.map((e) => [
          e.nombre,
          ESTADO_INSCRIPCION[e.estado] ?? e.estado,
          e.nota ?? "—",
          conPct(e.asistencia),
          e.ausencias,
          ...e.marcas.map((m) => (m ? MARCA_MATERIA[m] : "")),
        ]),
        cuadricula: true,
      },
    ],
  };
}
