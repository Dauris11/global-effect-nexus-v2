import { consultar } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import type { PrioridadItem } from "@/lib/prioridades/types";
import { REGLAS, esTipoSolicitud } from "@/lib/solicitudes";
import { sinNotasDe } from "@/server/academico/pedir-notas";
import { sinRequisito, type Requisito } from "@/server/bienestar/recordar-requisitos";
import { notasListas } from "@/server/profesor/notas-listas";

/**
 * De cada pendiente, la propuesta que lo resuelve. Reglas fijas, sin modelo. `clave` es lo que identifica la cosa (para
 * no proponerla dos veces) y `descanso`, los días que se calla si una persona la descartó.
 */
export type Preparada = { herramienta: string; clave: Record<string, string>; argumentos: Record<string, string>; descanso: number };

/** Varias tareas atrasadas no pueden caer todas el mismo día. */
const TAREAS_POR_DIA = 2;
const MAXIMO = { tareas: 6, solicitudes: 8, otras: 6 };

const sumar = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const esLaborable = (dia: string) => ![0, 6].includes(new Date(`${dia}T12:00:00Z`).getUTCDay());

/** El enésimo día laborable después de `dia` (1 = el siguiente). */
export function laborableTras(dia: string, n: number): string {
  let d = dia;
  for (let faltan = n; faltan > 0; ) {
    d = sumar(d, 1);
    if (esLaborable(d)) faltan--;
  }
  return d;
}

const parte = (i: PrioridadItem, n: number) => i.id.split(":")[n] ?? "";
const de = (items: readonly PrioridadItem[], ...tipos: PrioridadItem["tipo"][]) => items.filter((i) => tipos.includes(i.tipo));

/** Tareas vencidas: quien coordina las mueve; quien no, le pide la fecha a su coordinación. */
export async function prepararTareas(items: readonly PrioridadItem[], hoy: string, coordina: boolean): Promise<Preparada[]> {
  const vencidas = de(items, "tarea_vencida").filter((i) => i.venceEn).sort((a, b) => b.score - a.score);
  if (vencidas.length === 0) return [];
  // Las que creó Elly no se posponen solas: siguen ahí hasta que se resuelva lo que piden.
  const suyas = new Set((await consultar<{ id: string }>("SELECT id FROM tarea WHERE id = ANY($1::uuid[]) AND metadata ? 'elly'", [vencidas.map((i) => parte(i, 1))])).map((t) => t.id));

  return vencidas.filter((i) => !suyas.has(parte(i, 1))).slice(0, MAXIMO.tareas).map((i, n) => {
    const tarea_id = parte(i, 1);
    return {
      herramienta: coordina ? "reprogramar_tarea" : "pedir_fecha_tarea", clave: { tarea_id }, descanso: 14,
      argumentos: { tarea_id, nueva_fecha: laborableTras(hoy, 1 + Math.floor(n / TAREAS_POR_DIA)), fecha_vista: diaEnRD(i.venceEn) },
    };
  });
}

/** Un proyecto atrasado cierra cuando acabe su última tarea abierta y, si no hay fecha que mirar, en dos semanas. */
export async function prepararProyectos(items: readonly PrioridadItem[], hoy: string): Promise<Preparada[]> {
  const ids = de(items, "proyecto_atrasado").map((i) => parte(i, 1));
  if (ids.length === 0) return [];
  const filas = await consultar<{ id: string; fin: string; ultima: string | null }>(
    `SELECT p.id, p.fecha_fin::text AS fin,
            (SELECT max(t.fecha_limite)::text FROM tarea t WHERE t.proyecto_id = p.id AND t.estado NOT IN ('completada', 'cancelada')) AS ultima
       FROM proyecto p WHERE p.id = ANY($1::uuid[]) AND p.fecha_fin IS NOT NULL ORDER BY p.fecha_fin DESC`,
    [ids],
  );
  const minimo = laborableTras(hoy, 10);

  return filas.slice(0, MAXIMO.otras).map((p) => ({
    herramienta: "reprogramar_proyecto", clave: { proyecto_id: p.id }, descanso: 14,
    argumentos: { proyecto_id: p.id, nueva_fecha: p.ultima && p.ultima > minimo ? p.ultima : minimo, fecha_vista: p.fin },
  }));
}

/**
 * Solicitudes: el paso que sigue y la respuesta en borrador. Lo que lleva dinero (gasto, compra, pasaje, beca…) no se
 * propone nunca: aprobarlo crea deuda o entrega efectivo, y eso se decide en su pantalla.
 */
export async function prepararSolicitudes(items: readonly PrioridadItem[]): Promise<Preparada[]> {
  const ids = de(items, "solicitud_por_decidir", "alta_expediente_por_revisar").map((i) => parte(i, 1));
  if (ids.length === 0) return [];
  const filas = await consultar<{ id: string; tipo: string; estado: string; titulo: string; monto: string | null; fecha: string | null; hora: string | null }>(
    `SELECT id, tipo, estado, titulo, monto::text, to_char(fecha_requerida, 'DD/MM/YYYY') AS fecha, hora_preferida AS hora FROM solicitud WHERE id = ANY($1::uuid[]) ORDER BY created_at`,
    [ids],
  );
  const PASO: Record<string, string> = { solicitado: "tomar", enviada: "tomar", en_revision: "aprobar", aprobada: "completar" };

  return filas.flatMap((s): Preparada[] => {
    const accion = PASO[s.estado];
    if (!accion || !esTipoSolicitud(s.tipo) || REGLAS[s.tipo].monto !== "no" || s.monto !== null) return [];

    return [{ herramienta: "gestionar_solicitud", clave: { solicitud_id: s.id, estado_vista: s.estado }, descanso: 7, argumentos: { solicitud_id: s.id, accion, estado_vista: s.estado, ...respuestaDe(s, accion) } }];
  }).slice(0, MAXIMO.solicitudes);
}

function respuestaDe(s: { tipo: string; titulo: string; fecha: string | null; hora: string | null }, accion: string): { comentario?: string } {
  if (accion === "aprobar" && s.tipo === "cita_administracion" && s.fecha) return { comentario: `Tu cita queda confirmada para el ${[s.fecha, s.hora].filter(Boolean).join(", ")}.` };
  if (accion === "aprobar" && s.tipo === "permiso") return { comentario: `Tu permiso${s.fecha ? ` del ${s.fecha}` : ""} queda aprobado.` };
  if (accion === "aprobar" && (s.tipo === "constancia" || s.tipo === "carta")) return { comentario: "Aprobada. Te avisamos cuando el documento esté listo." };
  if (accion === "completar" && (s.tipo === "constancia" || s.tipo === "carta")) return { comentario: "Tu documento está listo: pásalo a buscar por Administración." };
  return {};
}

const llano = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^(licenciatura|lic\.?|ingenieria|ing\.?|tecnico) en /, "").replace(/\s+/g, " ").trim();

/** Expedientes: la carrera que ya está escrita a mano y solo falta enlazar, y la cuenta de quien tiene correo. */
export async function prepararExpedientes(items: readonly PrioridadItem[]): Promise<Preparada[]> {
  const ids = de(items, "expediente_incompleto").map((i) => parte(i, 1));
  if (ids.length === 0) return [];
  const filas = await consultar<{ id: string; estado: string; programa: string | null; email: string | null; cuenta: boolean; carrera: boolean; carreras: { id: string; nombre: string }[] }>(
    `SELECT e.id, e.estado::text AS estado, e.programa, nullif(e.email::text, '') AS email, e.usuario_id IS NOT NULL AS cuenta, e.carrera_id IS NOT NULL AS carrera,
            coalesce((SELECT json_agg(json_build_object('id', c.id, 'nombre', c.nombre)) FROM carrera c WHERE c.universidad_id = e.universidad_id), '[]'::json) AS carreras
       FROM estudiante e WHERE e.id = ANY($1::uuid[]) ORDER BY e.created_at`,
    [ids],
  );

  return filas.flatMap((e): Preparada[] => {
    const iguales = e.programa ? e.carreras.filter((c) => llano(c.nombre) === llano(e.programa!)) : [];
    return [
      // Solo si coincide con una y nada más que una: entre dos, elegir sería adivinar.
      ...(!e.carrera && iguales.length === 1 ? [{ herramienta: "poner_carrera", clave: { estudiante_id: e.id }, descanso: 60, argumentos: { estudiante_id: e.id, carrera_id: iguales[0].id } }] : []),
      ...(!e.cuenta && e.estado === "activo" && e.email ? [{ herramienta: "invitar_estudiante", clave: { estudiante_id: e.id }, descanso: 30, argumentos: { estudiante_id: e.id } }] : []),
    ];
  }).slice(0, MAXIMO.otras);
}

/** Notas finales que ya salen de lo calificado, y el récord que falta por universidad. */
export async function prepararNotas(items: readonly PrioridadItem[]): Promise<Preparada[]> {
  const finales = await Promise.all(
    de(items, "nota_final_pendiente").slice(0, MAXIMO.otras).map(async (i): Promise<Preparada[]> => {
      const [clase_id, periodo_id] = [parte(i, 1), parte(i, 2)];
      const listas = await notasListas(clase_id, periodo_id);
      return listas ? [{ herramienta: "poner_notas_finales", clave: { clase_id, periodo_id, huella: listas.huella }, descanso: 14, argumentos: { clase_id, periodo_id, huella: listas.huella } }] : [];
    }),
  );
  const pedir = await Promise.all(
    de(items, "calificaciones_por_subir").slice(0, MAXIMO.otras).map(async (i): Promise<Preparada[]> => {
      const universidad_id = parte(i, 1);
      const [p] = await consultar<{ nombre: string }>("SELECT nombre FROM periodo WHERE id = $1", [parte(i, 2)]);
      if (!p || (await sinNotasDe(universidad_id, p.nombre)).length === 0) return [];
      return [{ herramienta: "pedir_notas_becados", clave: { universidad_id, periodo: p.nombre }, descanso: 60, argumentos: { universidad_id, periodo: p.nombre } }];
    }),
  );

  return [...finales, ...pedir].flat();
}

export async function prepararRequisitos(items: readonly PrioridadItem[]): Promise<Preparada[]> {
  const listas = await Promise.all(
    de(items, "servicio_mensual_incumplido", "reunion_mensual_pendiente").map(async (i): Promise<Preparada[]> => {
      const que: Requisito = i.tipo === "servicio_mensual_incumplido" ? "servicio" : "reunion";
      const mes = parte(i, 1);
      return (await sinRequisito(que, mes)).length === 0 ? [] : [{ herramienta: "recordar_requisito_mes", clave: { que, mes }, descanso: 60, argumentos: { que, mes } }];
    }),
  );

  return listas.flat();
}
