import type { UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { diaEnRD, fechaCorta } from "@/lib/fechas";
import { mensajeDeNotas, sinNotasDe } from "@/server/academico/pedir-notas";
import { esRequisito, mensajeDeRequisito, sinRequisito } from "@/server/bienestar/recordar-requisitos";
import { buscarHerramienta, puedeUsarHerramienta } from "@/server/ia/herramientas";
import { notasListas } from "@/server/profesor/notas-listas";

/** Una propuesta del turno solo vale mientras lo que vio siga igual: si alguien ya movió o cerró la cosa, se cae. */
export const SQL_VIGENTE = `
  a.estado = 'propuesta' AND a.argumentos ? 'turno'
  AND CASE a.herramienta
        WHEN 'reprogramar_tarea' THEN a.argumentos->>'nueva_fecha' > $1::text AND ${tareaIgual()}
        WHEN 'pedir_fecha_tarea' THEN a.argumentos->>'nueva_fecha' > $1::text AND ${tareaIgual()}
        WHEN 'reprogramar_proyecto' THEN a.argumentos->>'nueva_fecha' > $1::text
             AND EXISTS (SELECT 1 FROM proyecto p WHERE p.id::text = a.argumentos->>'proyecto_id' AND p.fecha_fin::text = a.argumentos->>'fecha_vista'
                            AND p.estado NOT IN ('completado', 'cancelado') AND coalesce(p.progreso, 0) < 100)
        WHEN 'recordar_requisito_mes' THEN a.argumentos->>'mes' = to_char($1::date - interval '1 month', 'YYYY-MM')
        WHEN 'gestionar_solicitud' THEN EXISTS (SELECT 1 FROM solicitud s WHERE s.id::text = a.argumentos->>'solicitud_id' AND s.estado = a.argumentos->>'estado_vista')
        WHEN 'invitar_estudiante' THEN EXISTS (SELECT 1 FROM estudiante e WHERE e.id::text = a.argumentos->>'estudiante_id' AND e.usuario_id IS NULL AND e.estado = 'activo')
        WHEN 'poner_carrera' THEN EXISTS (SELECT 1 FROM estudiante e WHERE e.id::text = a.argumentos->>'estudiante_id' AND e.carrera_id IS NULL)
        ELSE true END`;

function tareaIgual() {
  return `EXISTS (SELECT 1 FROM tarea t WHERE t.id::text = a.argumentos->>'tarea_id' AND t.estado NOT IN ('completada', 'cancelada')
                     AND t.fecha_limite::text = a.argumentos->>'fecha_vista')`;
}

/** `aparte`: es una decisión sobre una persona o sale del portal, así que «Aprobar todas» no la incluye. */
export type PropuestaElly = { id: string; tipo: "tarea" | "mensaje" | "solicitud" | "expediente" | "nota" | "proyecto"; titulo: string; detalle: string; aparte: boolean };

type Descrita = Omit<PropuestaElly, "id"> | null;
type Args = Record<string, string>;
type Describir = (a: Args, en: boolean, usuario: UsuarioSesion) => Promise<Descrita>;

const unir = (...partes: (string | null | undefined | false)[]) => partes.filter(Boolean).join(" · ");
const dia = (f: string, en: boolean) => fechaCorta(f, en ? "en" : "es");
const recortar = (s: string | null, n = 160) => (s && s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

async function tareaDe(a: Args, usuario: UsuarioSesion) {
  return consultarUna<{ titulo: string; quien: string | null }>(
    `SELECT t.titulo, (SELECT string_agg(u.nombre, ', ' ORDER BY u.nombre) FROM tarea_asignado ta JOIN usuario u ON u.id = ta.usuario_id
                        WHERE ta.tarea_id = t.id AND ta.usuario_id <> $2) AS quien
       FROM tarea t WHERE t.id = $1`,
    [a.tarea_id, usuario.id],
  );
}

const PASO: Record<string, [string, string]> = { tomar: ["Tomar", "Take"], aprobar: ["Aprobar", "Approve"], completar: ["Completar", "Complete"] };

/** Cómo se lee cada propuesta. Todo sale de la base al pintarla, no de lo que se guardó por la mañana. */
const DESCRIBIR: Record<string, Describir> = {
  async reprogramar_tarea(a, en, usuario) {
    const t = await tareaDe(a, usuario);
    if (!t) return null;
    const fecha = dia(a.nueva_fecha, en);
    return {
      tipo: "tarea", aparte: false,
      titulo: en ? `Move “${t.titulo}” to ${fecha}` : `Mover «${t.titulo}» al ${fecha}`,
      detalle: unir(`${en ? "Was due" : "Venció el"} ${dia(a.fecha_vista, en)}`, a.pedida_por ? `${en ? "Requested by" : "Lo pide"} ${a.pedida_por}` : t.quien),
    };
  },
  async pedir_fecha_tarea(a, en, usuario) {
    const t = await tareaDe(a, usuario);
    if (!t) return null;
    const fecha = dia(a.nueva_fecha, en);
    return { tipo: "tarea", aparte: false, titulo: en ? `Ask to move “${t.titulo}” to ${fecha}` : `Pedir a coordinación mover «${t.titulo}» al ${fecha}`, detalle: `${en ? "Was due" : "Venció el"} ${dia(a.fecha_vista, en)}` };
  },
  async reprogramar_proyecto(a, en) {
    const p = await consultarUna<{ nombre: string; progreso: number; abiertas: number }>(
      `SELECT nombre, coalesce(progreso, 0) AS progreso, (SELECT count(*)::int FROM tarea t WHERE t.proyecto_id = p.id AND t.estado NOT IN ('completada', 'cancelada')) AS abiertas FROM proyecto p WHERE id = $1`,
      [a.proyecto_id],
    );
    if (!p) return null;
    const fecha = dia(a.nueva_fecha, en);
    return {
      tipo: "proyecto", aparte: false,
      titulo: en ? `Move the end of “${p.nombre}” to ${fecha}` : `Mover el cierre de «${p.nombre}» al ${fecha}`,
      detalle: unir(`${en ? "Was due" : "Venció el"} ${dia(a.fecha_vista, en)}`, `${p.progreso} %`, en ? `${p.abiertas} open tasks` : `${p.abiertas} ${p.abiertas === 1 ? "tarea abierta" : "tareas abiertas"}`),
    };
  },
  async recordar_requisito_mes({ que, mes }, en) {
    if (!esRequisito(que)) return null;
    return escribirA((await sinRequisito(que, mes)).length, mensajeDeRequisito(que, mes, en ? "en" : "es").mensaje, en);
  },
  async pedir_notas_becados({ universidad_id, periodo }, en) {
    const u = await consultarUna<{ siglas: string }>("SELECT siglas FROM universidad WHERE id = $1", [universidad_id]);
    const d = escribirA((await sinNotasDe(universidad_id, periodo)).length, mensajeDeNotas(periodo, en ? "en" : "es").mensaje, en);
    return d && u ? { ...d, titulo: `${d.titulo} · ${u.siglas}` } : null;
  },
  async gestionar_solicitud(a, en) {
    const s = await consultarUna<{ folio: string; titulo: string; detalle: string | null; dias: number; quien: string | null; alta: boolean; falta: string }>(
      `SELECT s.folio::text AS folio, s.titulo, s.detalle, ((now() AT TIME ZONE 'America/Santo_Domingo')::date - (s.created_at AT TIME ZONE 'America/Santo_Domingo')::date) AS dias, coalesce(e.nombre, u.nombre) AS quien, s.tipo = 'alta_expediente' AS alta,
              concat_ws(', ', CASE WHEN e.universidad_id IS NULL THEN $2 END, CASE WHEN e.carrera_id IS NULL THEN $3 END, CASE WHEN nullif(e.email::text, '') IS NULL THEN $4 END) AS falta
         FROM solicitud s LEFT JOIN estudiante e ON e.id = s.estudiante_id LEFT JOIN usuario u ON u.id = s.solicitante_id WHERE s.id = $1`,
      [a.solicitud_id, en ? "university" : "universidad", en ? "degree" : "carrera", en ? "email" : "correo"],
    );
    const paso = PASO[a.accion];
    if (!s || !paso) return null;
    return {
      // Tomarla solo dice «me encargo»; aprobar o completar sí decide.
      tipo: "solicitud", aparte: a.accion !== "tomar",
      titulo: `${paso[en ? 1 : 0]} «${s.titulo}»`,
      detalle: unir(
        `#${s.folio}`, s.quien, s.dias > 0 && (en ? `waiting ${s.dias} days` : `espera hace ${s.dias} ${s.dias === 1 ? "día" : "días"}`),
        s.alta && s.falta && `${en ? "missing" : "falta"} ${s.falta}`, recortar(s.detalle), a.comentario && `${en ? "Reply" : "Respuesta"}: «${a.comentario}»`,
      ),
    };
  },
  async invitar_estudiante(a, en) {
    const e = await consultarUna<{ nombre: string; email: string | null }>("SELECT nombre, email::text AS email FROM estudiante WHERE id = $1", [a.estudiante_id]);
    return e?.email ? { tipo: "expediente", aparte: true, titulo: en ? `Create ${e.nombre}'s account and invite them` : `Crear la cuenta de ${e.nombre} y enviarle la invitación`, detalle: e.email } : null;
  },
  async poner_carrera(a, en) {
    const e = await consultarUna<{ nombre: string; programa: string | null; carrera: string; siglas: string }>(
      `SELECT e.nombre, e.programa, c.nombre AS carrera, u.siglas FROM estudiante e JOIN carrera c ON c.id = $2 AND c.universidad_id = e.universidad_id JOIN universidad u ON u.id = c.universidad_id WHERE e.id = $1`,
      [a.estudiante_id, a.carrera_id],
    );
    return e ? { tipo: "expediente", aparte: false, titulo: en ? `Set ${e.nombre}'s degree: ${e.carrera}` : `Poner la carrera de ${e.nombre}: ${e.carrera}`, detalle: unir(e.siglas, e.programa && (en ? `file says “${e.programa}”` : `el expediente dice «${e.programa}»`)) } : null;
  },
  async poner_notas_finales(a, en) {
    const l = await notasListas(a.clase_id, a.periodo_id);
    if (!l || l.huella !== a.huella) return null;
    return {
      tipo: "nota", aparte: true,
      titulo: en ? `Set ${l.notas.length} final grades in ${l.clase}` : `Poner ${l.notas.length} ${l.notas.length === 1 ? "nota final" : "notas finales"} de ${l.clase}`,
      detalle: unir(l.notas.map((n) => `${n.nombre} ${n.nota}${n.decision === "reprobada" ? (en ? " (fails)" : " (reprueba)") : ""}`).join(", "), l.sinNota > 0 && (en ? `${l.sinNota} without submitted work are left to you` : `${l.sinNota} sin entregas ${l.sinNota === 1 ? "queda" : "quedan"} para ti`)),
    };
  },
};

function escribirA(n: number, mensaje: string, en: boolean): Descrita {
  return n === 0 ? null : { tipo: "mensaje", aparte: false, titulo: en ? `Write to ${n} scholarship ${n === 1 ? "student" : "students"}` : `Escribir a ${n} ${n === 1 ? "becado" : "becados"}`, detalle: `«${mensaje}»` };
}

/** Lo que Elly dejó listo y sigue en pie, con palabras de la base y no del momento en que se guardó. */
export async function propuestasDeElly(usuario: UsuarioSesion, idioma: "es" | "en"): Promise<PropuestaElly[]> {
  const filas = await consultar<{ id: string; herramienta: string; argumentos: Args }>(
    `SELECT a.id, a.herramienta, a.argumentos FROM ai_accion a
      WHERE a.usuario_id = $2 AND ${SQL_VIGENTE}
      ORDER BY a.herramienta, a.argumentos->>'nueva_fecha' NULLS FIRST, a.created_at LIMIT 40`,
    [diaEnRD(), usuario.id],
  );

  const propuestas = await Promise.all(
    filas.map(async ({ id, herramienta: nombre, argumentos }): Promise<PropuestaElly | null> => {
      const herramienta = buscarHerramienta(nombre);
      if (!herramienta || !DESCRIBIR[nombre] || !puedeUsarHerramienta(usuario, herramienta, "acciones")) return null;
      const d = await DESCRIBIR[nombre](argumentos, idioma === "en", usuario);

      return d && { id, ...d };
    }),
  );

  return propuestas.filter((p) => p !== null);
}
