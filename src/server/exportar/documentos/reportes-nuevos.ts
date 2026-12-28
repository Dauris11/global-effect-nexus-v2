import { estadoDeUbicacion } from "@/lib/habitudes-horario";
import { BANDAS, UMBRAL_BANDA } from "@/lib/notas";
import { ETIQUETA_ROL_ES } from "@/server/exportar/etiquetas";
import { materiasGestionadas, periodosGestionados, resumenDeNotas } from "@/server/academico/consultas";
import { reporteImpactoHabitudes } from "@/server/habitudes/consultas";
import { consumoPorAgente, consumoPorModelo, consumoYLimitesPorUsuario, resumenDelMesDetalle } from "@/server/ia/consultas-admin";
import { resumenVozDelMes } from "@/server/ia/voz";
import { cifrasEquipo, repartoPorRol } from "@/server/personal/consultas";
import { clases360, entregasDeClases360 } from "@/server/profesor/consultas";
import { cifrasAcademicas, promedioPorMateria360 } from "@/server/reportes/consultas";

import type { Bloque, Celda, Documento } from "../documento";

/**
 * Académico, 360, Habitudes, Equipo y Uso de IA sin pantalla: son los que se mandan por correo. Las mismas consultas
 * que sus páginas, sin filtro de período.
 */

const tabla = (titulo: string, columnas: string[], filas: Celda[][]): Bloque[] => [
  { tipo: "seccion", titulo },
  { tipo: "tabla", nombreHoja: titulo.slice(0, 31), columnas, alinear: columnas.map((_, i) => (i === 0 ? "l" : "r")), filas },
];
const NOMBRE_BANDA: Record<(typeof BANDAS)[number], string> = { excelente: "Excelente", buena: "Buena", riesgo: "En riesgo", critica: "Crítica" };
const usd = (v: number | null) => (v === null ? "—" : v.toFixed(2));

export async function documentoReporteAcademico(): Promise<Documento> {
  const [notas, periodos, materias, cifras] = await Promise.all([resumenDeNotas({ umbrales: UMBRAL_BANDA }), periodosGestionados(), materiasGestionadas({ periodoId: null, busqueda: "" }), cifrasAcademicas()]);
  const activas = materias.filter((m) => m.estado === "activa");
  const porDocente = new Map<string, number>();

  for (const m of activas) porDocente.set(m.profesor_nombre ?? "Sin docente", (porDocente.get(m.profesor_nombre ?? "Sin docente") ?? 0) + 1);

  return {
    titulo: "Reporte académico",
    subtitulo: "Todos los períodos",
    nombreArchivo: "reporte-academico",
    bloques: [
      { tipo: "datos", filas: [["Notas registradas", notas.total], ["Promedio", notas.promedio?.toFixed(1) ?? "—"], ["Aprobadas", notas.aprobadas], ["Reprobadas", notas.total - notas.aprobadas], ["Estudiantes", cifras.estudiantes], ["Materias activas", activas.length]] },
      ...tabla("Notas por banda", ["Banda", "Notas"], BANDAS.map((b) => [NOMBRE_BANDA[b], notas[b]])),
      ...tabla("Inscripciones por período", ["Período", "Inscripciones"], periodos.map((p) => [p.nombre, p.inscripciones + p.inscripciones_360])),
      ...tabla("Materias por docente", ["Docente", "Materias"], [...porDocente].sort((a, b) => b[1] - a[1])),
    ],
  };
}

export async function documentoReporte360(): Promise<Documento> {
  const [cifras, promedios, clases, entregas] = await Promise.all([cifrasAcademicas(), promedioPorMateria360(null), clases360(null), entregasDeClases360(null)]);
  const calificadas = entregas.filter((e) => e.estado === "calificado").length;

  return {
    titulo: "Reporte de Global Effect 360",
    nombreArchivo: "reporte-global-effect-360",
    bloques: [
      { tipo: "datos", filas: [["Estudiantes cursando", cifras.cursando_360], ["Clases", cifras.clases_360], ["Entregas por calificar", entregas.length - calificadas], ["Entregas calificadas", calificadas]] },
      ...tabla("Promedio por materia", ["Materia", "Promedio"], promedios.map((m) => [m.clave, m.promedio])),
      ...tabla("Inscritos por clase", ["Clase", "Inscritos"], [...clases].sort((a, b) => b.inscritos - a.inscritos).map((c) => [c.nombre, c.inscritos])),
    ],
  };
}

export async function documentoReporteHabitudes(): Promise<Documento> {
  const { porMes, porLiceo, porProfesor, evidencias } = await reporteImpactoHabitudes();
  const ubicacion = { en_liceo: "En el liceo", fuera_del_liceo: "Fuera del liceo", ubicacion_sin_comprobar: "Sin comprobar" };
  const suma = (campo: "visitas" | "estudiantes") => porLiceo.reduce((n, l) => n + l[campo], 0);

  return {
    titulo: "Reporte de Habitudes",
    nombreArchivo: "reporte-habitudes",
    bloques: [
      { tipo: "datos", filas: [["Visitas realizadas", suma("visitas")], ["Estudiantes impactados", suma("estudiantes")], ["Liceos con visitas", porLiceo.filter((l) => l.visitas > 0).length]] },
      ...tabla("Impacto por mes", ["Mes", "Visitas", "Estudiantes"], porMes.map((m) => [m.mes, m.visitas, m.estudiantes])),
      ...tabla("Impacto por liceo", ["Liceo", "Visitas", "Estudiantes"], porLiceo.map((l) => [l.liceo, l.visitas, l.estudiantes])),
      ...tabla("Evidencia por profesor (últimos 6 meses)", ["Profesor", "Visitas", "Con fotos", "En el liceo", "Fuera del liceo", "Sin comprobar", "Estudiantes"], porProfesor.map((p) => [p.profesor, p.visitas, p.conFotos, p.enLiceo, p.fuera, p.sinComprobar, p.estudiantes])),
      ...tabla("Visitas y clases (últimos 6 meses)", ["Fecha", "Profesor", "Liceo", "Estudiantes", "Fotos", "Ubicación", "Metros"], evidencias.map((e) => [e.fecha, e.profesor, e.liceo, e.estudiantes, e.fotos, ubicacion[estadoDeUbicacion(e)], e.distancia_m ?? ""])),
    ],
  };
}

export async function documentoReporteEquipo(): Promise<Documento> {
  const [cifras, roles] = await Promise.all([cifrasEquipo(), repartoPorRol()]);

  return {
    titulo: "Reporte del equipo",
    nombreArchivo: "reporte-equipo",
    bloques: [
      { tipo: "datos", filas: [["Cuentas", cifras.total], ["Activas", cifras.activas], ["Sin primer acceso", cifras.sin_entrar], ["Desactivadas", cifras.inactivas]] },
      ...tabla("Personas por rol", ["Rol", "Personas"], roles.map((r) => [ETIQUETA_ROL_ES(r.rol), r.total])),
    ],
  };
}

export async function documentoReporteIA(): Promise<Documento> {
  const [mes, voz, agentes, modelos, personas] = await Promise.all([resumenDelMesDetalle(), resumenVozDelMes(), consumoPorAgente(), consumoPorModelo(), consumoYLimitesPorUsuario()]);
  const consumo = (filas: typeof agentes) => filas.map((f) => [f.clave, f.llamadas, f.tokens, usd(f.costo)]);
  const columnas = (primera: string) => [primera, "Llamadas", "Tokens", "Costo (US$)"];

  return {
    titulo: "Reporte de uso de IA",
    subtitulo: "Mes en curso",
    nombreArchivo: "reporte-uso-de-ia",
    bloques: [
      { tipo: "datos", filas: [["Consultas", mes.consultas], ["Personas", mes.personas], ["Conversaciones", mes.conversaciones], ["Tokens", mes.tokens], ["Costo (US$)", usd(mes.costo)], ["Costo de la voz (US$)", usd(voz.costoUsd)]] },
      ...tabla("Consumo por persona", ["Persona", "Rol", "Conversaciones", "Tokens", "Costo (US$)"], personas.filter((u) => u.tokensMes > 0 || u.conversaciones > 0).map((u) => [u.nombre, ETIQUETA_ROL_ES(u.rol), u.conversaciones, u.tokensMes, usd(u.costo)])),
      ...tabla("Consumo por agente", columnas("Agente"), consumo(agentes)),
      ...tabla("Consumo por modelo", columnas("Modelo"), consumo(modelos)),
    ],
  };
}
