import type { UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna } from "@/lib/db";
import { diaEnRD, fechaCorta } from "@/lib/fechas";
import { mensajeDeNotas, sinNotasDe } from "@/server/academico/pedir-notas";
import { esRequisito, mensajeDeRequisito, sinRequisito } from "@/server/bienestar/recordar-requisitos";
import { resumenDelComedor } from "@/server/comida/consultas";
import { buscarHerramienta, puedeUsarHerramienta, textoDePropuesta } from "@/server/ia/herramientas";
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
        WHEN 'enviar_carta' THEN EXISTS (SELECT 1 FROM correo_patrocinador c WHERE c.id::text = a.argumentos->>'carta_id' AND c.estado = 'retenido' AND md5(c.traduccion) = a.argumentos->>'huella')
        WHEN 'vincular_carta' THEN EXISTS (SELECT 1 FROM correo_patrocinador c WHERE c.id::text = a.argumentos->>'carta_id' AND c.estado = 'sin_identificar')
        WHEN 'revisar_carta' THEN EXISTS (SELECT 1 FROM correo_patrocinador c WHERE c.id::text = a.argumentos->>'carta_id'
                                             AND (c.estado = 'sin_patrocinador' OR (c.estado = 'retenido' AND c.traduccion IS NULL)))
        WHEN 'escribir_patrocinador' THEN EXISTS (SELECT 1 FROM asignacion_beca b JOIN patrocinador p ON p.id = b.patrocinador_id AND p.estado = 'activo'
                                             WHERE b.patrocinador_id::text = a.argumentos->>'patrocinador_id' AND b.estado = 'activo' AND b.fecha_fin::text = a.argumentos->>'vence')
        WHEN 'dar_plato_libre' THEN EXISTS (SELECT 1 FROM inscripcion_comida i WHERE i.id::text = a.argumentos->>'inscripcion_id' AND i.estado = 'espera' AND i.fecha = $1::date)
        WHEN 'cerrar_viaje' THEN EXISTS (SELECT 1 FROM transporte_viaje v WHERE v.id::text = a.argumentos->>'viaje_id' AND v.estado = 'en_curso' AND v.fecha < $1::date)
        WHEN 'crear_tarea_reunion' THEN EXISTS (SELECT 1 FROM reunion r WHERE r.id::text = a.argumentos->>'reunion_id' AND r.estado <> 'cancelada' AND md5(r.conclusiones_o_minuta) = a.argumentos->>'huella')
             AND NOT EXISTS (SELECT 1 FROM tarea t WHERE t.metadata->>'reunion' = a.argumentos->>'reunion_id' AND t.metadata->>'linea' = a.argumentos->>'linea')
        ELSE true END`;

function tareaIgual() {
  return `EXISTS (SELECT 1 FROM tarea t WHERE t.id::text = a.argumentos->>'tarea_id' AND t.estado NOT IN ('completada', 'cancelada')
                     AND t.fecha_limite::text = a.argumentos->>'fecha_vista')`;
}

/** `aparte`: es una decisión sobre una persona o sale del portal, así que «Aprobar todas» no la incluye. */
export type PropuestaElly = { id: string; tipo: "tarea" | "mensaje" | "solicitud" | "expediente" | "nota" | "proyecto" | "carta" | "comida" | "transporte"; titulo: string; detalle: string; aparte: boolean };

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
  async crear_tarea_reunion(a, en) {
    const r = await consultarUna<{ reunion: string; persona: string }>("SELECT r.titulo AS reunion, u.nombre AS persona FROM reunion r JOIN usuario u ON u.id = $2 AND u.activo WHERE r.id = $1", [a.reunion_id, a.persona_id]);
    return r && {
      tipo: "tarea", aparte: false, titulo: en ? `Create a task for ${r.persona}: “${recortar(a.que)}”` : `Crear una tarea para ${r.persona}: «${recortar(a.que)}»`,
      detalle: unir(a.limite ? `${en ? "Due" : "Para el"} ${dia(a.limite, en)}` : en ? "No due date" : "Sin fecha límite", `${en ? "Meeting" : "Reunión"}: ${r.reunion}`, a.pedida_por && `${en ? "Requested by" : "Lo pide"} ${a.pedida_por}`),
    };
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
  async enviar_carta(a, en) {
    const c = await consultarUna<{ quien: string; para: string; correo: string; motivos: string[]; traduccion: string }>(
      `SELECT e.nombre AS quien, p.nombre AS para, p.email::text AS correo, c.motivos, c.traduccion FROM correo_patrocinador c
         JOIN estudiante e ON e.id = c.estudiante_id JOIN patrocinador p ON p.id = c.patrocinador_id WHERE c.id = $1`,
      [a.carta_id],
    );
    if (!c) return null;
    const aviso: Record<string, [string, string]> = { remitente_no_verificado: ["no se pudo comprobar que el correo sea suyo", "we could not verify the sender"] };
    return {
      tipo: "carta", aparte: true, titulo: en ? `Send ${c.quien}'s letter to ${c.para}` : `Enviar la carta de ${c.quien} a ${c.para}`,
      detalle: unir(c.correo, a.modo === "copia" && (en ? "in copy; addressed to the Foundation" : "en copia; va dirigida a la Fundación"), ...c.motivos.map((m) => aviso[m]?.[en ? 1 : 0]), `«${c.traduccion}»`),
    };
  },
  async vincular_carta(a, en) {
    const c = await consultarUna<{ quien: string; remitente: string; suyo: string | null; original: string }>(
      `SELECT e.nombre AS quien, c.remitente::text AS remitente, e.email::text AS suyo, c.texto_original AS original FROM correo_patrocinador c JOIN estudiante e ON e.id = $2 WHERE c.id = $1`,
      [a.carta_id, a.estudiante_id],
    );
    return c && { tipo: "carta", aparte: true, titulo: en ? `Link a letter to ${c.quien}` : `Vincular una carta a ${c.quien}`, detalle: unir(`${en ? "From" : "Llegó de"} ${c.remitente}`, c.suyo && `${en ? "on file" : "en su expediente"}: ${c.suyo}`, `«${recortar(c.original)}»`) };
  },
  async revisar_carta(a, en) {
    const c = await consultarUna<{ quien: string; mes: string; traducir: boolean }>("SELECT e.nombre AS quien, c.mes, c.estado = 'retenido' AS traducir FROM correo_patrocinador c JOIN estudiante e ON e.id = c.estudiante_id WHERE c.id = $1", [a.carta_id]);
    return c && {
      tipo: "carta", aparte: false, titulo: en ? `Review ${c.quien}'s letter again` : `Volver a revisar la carta de ${c.quien}`,
      detalle: unir(c.mes, c.traducir ? (en ? "it was never translated" : "se quedó sin traducir") : en ? "the student now has a sponsor" : "ya tiene patrocinador"),
    };
  },
  async escribir_patrocinador(a, en) {
    const p = await consultarUna<{ nombre: string; correo: string }>("SELECT nombre, email::text AS correo FROM patrocinador WHERE id = $1 AND nullif(email::text, '') IS NOT NULL", [a.patrocinador_id]);
    return p && { tipo: "carta", aparte: true, titulo: en ? `Ask ${p.nombre} about renewing` : `Preguntar a ${p.nombre} si renueva`, detalle: unir(p.correo, a.asunto, `«${a.mensaje}»`) };
  },
  async dar_plato_libre(a, en) {
    const [i, r] = await Promise.all([consultarUna<{ nombre: string; hora: string }>("SELECT nombre, left(hora_inscripcion, 5) AS hora FROM inscripcion_comida WHERE id = $1", [a.inscripcion_id]), resumenDelComedor(null)]);
    if (!i || r.cupos === 0 || r.fase === "cerrado") return null;
    return { tipo: "comida", aparte: false, titulo: en ? `Give the free lunch to ${i.nombre}` : `Dar el plato libre a ${i.nombre}`, detalle: unir(en ? `waiting since ${i.hora}` : `espera desde las ${i.hora}`, en ? `${r.cupos} free` : `${r.cupos} ${r.cupos === 1 ? "libre" : "libres"}`) };
  },
  async cerrar_viaje(a, en) {
    const v = await consultarUna<{ turno: string; fecha: string; chofer: string }>("SELECT h.nombre AS turno, v.fecha::text AS fecha, u.nombre AS chofer FROM transporte_viaje v JOIN transporte_horario h ON h.id = v.horario_id JOIN usuario u ON u.id = v.chofer_id WHERE v.id = $1", [a.viaje_id]);
    return v && { tipo: "transporte", aparte: false, titulo: en ? `Close the ${v.turno} trip of ${dia(v.fecha, en)}` : `Cerrar el viaje ${v.turno} del ${dia(v.fecha, en)}`, detalle: unir(v.chofer, en ? "left open" : "quedó abierto") };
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

/** Las tarjetas que quedaron sin decidir en un chat, para volver a enseñarlas al abrirlo. Pasada una semana ya no se ofrecen. */
export async function propuestasDeConversacion(usuario: UsuarioSesion, conversacionId: string): Promise<{ accionId: string; resumen: string }[]> {
  const filas = await consultar<{ id: string; herramienta: string; argumentos: Record<string, unknown> | null }>(
    `SELECT id, herramienta, argumentos FROM ai_accion
      WHERE usuario_id = $1 AND conversacion_id = $2 AND estado = 'propuesta' AND created_at > now() - interval '7 days'
      ORDER BY created_at LIMIT 10`,
    [usuario.id, conversacionId],
  );
  const tarjetas = await Promise.all(
    filas.map(async ({ id, herramienta: nombre, argumentos }) => {
      const herramienta = buscarHerramienta(nombre);
      if (!herramienta || !puedeUsarHerramienta(usuario, herramienta, "acciones")) return null;
      const resumen = await textoDePropuesta(herramienta, usuario, argumentos ?? {}, usuario.idioma);

      return resumen && { accionId: id, resumen };
    }),
  );

  return tarjetas.filter((t) => t !== null && t !== "");
}
