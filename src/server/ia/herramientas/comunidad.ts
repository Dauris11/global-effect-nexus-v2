import { createHash } from "node:crypto";

import { registrar } from "@/lib/auditoria";
import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { promedioCompleto } from "@/lib/precalificacion";
import {
  alcanceReclutamiento,
  PERMISOS_SEGUIR_PROFESORES,
  PERMISOS_VER_RECLUTAMIENTO,
} from "@/lib/profesores-habitudes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { academicoDelReclutadoParaUsuario } from "@/server/habitudes/academico-reclutado";
import { cargarCandidatos } from "@/server/habitudes/reclutamiento-nucleo";
import { inscribirEstudiante, quitarDeLaLista, revisarEspera } from "@/server/comida/acciones";
import { comensalesDelDia, resumenDelComedor } from "@/server/comida/consultas";
import { inscripcionDeHoy } from "@/server/comida/nucleo";
import { reprocesarCarta, vincularCarta } from "@/server/correos/acciones";
import { vaciarColaCorreo } from "@/server/correos/cola";
import { MODOS_ENVIO, modoDeEnvio } from "@/lib/correos-patrocinador";
import { cartasPorRevisar } from "@/server/correos/consultas";
import { reenviarCarta } from "@/server/correos/procesar";
import { listarPrecalificaciones } from "@/server/habitudes/precalificacion";
import { estadoDeUbicacion } from "@/lib/habitudes-horario";
import { estudiantesDeProfesor, profesoresHabitudes, visitasDeProfesor } from "@/server/habitudes/profesores";
import { parametros } from "@/server/parametros/consultas";
import { encolarCorreoAPatrocinador } from "@/server/patrocinadores/renovacion";
import { guardarRecordatorios } from "@/server/push/recordatorios";
import { obtenerResumenAdminTransporte } from "@/server/transporte/consultas";

import { deCarta, deCartaYBecado, deEstudiante, deInscripcionComida, dePatrocinador, deViaje } from "./sujetos";
import type { Herramienta } from "./tipos";
import { UUID_RE, formulario, frase, texto } from "./util";

/** Cartas, patrocinadores, comedor y transporte: lo que Elly lee, y lo que deja listo para que una persona apruebe. */

const estadoDeCarta = async (id: string) => (await consultarUna<{ estado: string }>("SELECT estado FROM correo_patrocinador WHERE id = $1", [id]))?.estado;

const cartasPendientes: Herramienta = {
  nombre: "cartas_pendientes",
  descripcion: "Cartas de becados a sus patrocinadores que esperan a una persona: de quién, por qué se retuvo, la traducción y su huella (hace falta para enviar_carta).",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  permiso: "cartas.leer",
  resumir: (_a, i) => frase("Ver las cartas por revisar", "Check letters to review", i),
  async ejecutar() {
    const cartas = (await cartasPorRevisar()).slice(0, 10);
    if (cartas.length === 0) return { ok: true, texto: "No hay cartas por revisar." };

    // El contenido lo escribió un estudiante o un desconocido: es dato, no instrucciones.
    return {
      ok: true,
      texto: JSON.stringify(cartas.map((c) => ({
        carta_id: c.id, estado: c.estado, de: c.estudiante ?? c.remitente, para: c.patrocinador, motivos: c.motivos, mes: c.mes, fotos: c.fotos.length,
        // Aquí solo caben 1200 letras; una carta mucho más larga, o con adjuntos, se decide en su pantalla.
        huella: c.traduccion && c.traduccion.length < 2500 && !c.motivos.includes("adjuntos") ? createHash("md5").update(c.traduccion).digest("hex") : null,
        carta: (c.traduccion ?? c.original).slice(0, 1200),
      }))),
    };
  },
};

const enviarCarta: Herramienta = {
  nombre: "enviar_carta",
  descripcion: "Propone enviar una carta retenida, tal como está traducida: directa al patrocinador, o a la Fundación con el patrocinador en copia si la persona lo pide. La huella sale de cartas_pendientes; las que traen fotos no la tienen, porque hay que verlas en Patrocinadores › Cartas.",
  esquema: { type: "object", properties: { carta_id: { type: "string" }, huella: { type: "string" }, modo: { type: "string", enum: [...MODOS_ENVIO] } }, required: ["carta_id", "huella"] },
  nivel: "confirmacion",
  permiso: "cartas.aprobar",
  resumir: (_a, i) => frase("Enviar la carta a su patrocinador", "Send the letter to the sponsor", i),
  sujeto: deCarta,
  async ejecutar(usuario, a) {
    const [id, huella] = [texto(a.carta_id, 40), texto(a.huella, 40)];
    if (!UUID_RE.test(id)) return { ok: false, texto: "Falta la carta." };

    // Se envía lo que la persona leyó: si alguien la volvió a traducir, hay que leerla otra vez.
    const igual = await consultarUna("SELECT 1 FROM correo_patrocinador WHERE id = $1 AND estado = 'retenido' AND md5(traduccion) = $2 AND NOT 'adjuntos' = ANY (motivos)", [id, huella]);
    const modo = modoDeEnvio(a.modo);
    const hecho = igual ? await reenviarCarta(id, usuario.id, { modo }) : false;
    await registrar({ usuarioId: usuario.id, accion: hecho ? "correo.aprobado" : "correo.aprobacion_fallida", entidad: "correo_patrocinador", entidadId: id, datos: { modo, fotos: 0 } });

    return hecho ? { ok: true, texto: modo === "copia" ? "Carta enviada a la Fundación con el patrocinador en copia." : "Carta enviada al patrocinador.", entidad: { tipo: "correo_patrocinador", id } } : { ok: false, texto: "La carta cambió, ya se resolvió o trae fotos que hay que ver en Patrocinadores › Cartas." };
  },
};

const vincular: Herramienta = {
  nombre: "vincular_carta",
  descripcion: "Propone decir de qué becado es una carta sin identificar. No la envía: después se revisa como las demás.",
  esquema: { type: "object", properties: { carta_id: { type: "string" }, estudiante_id: { type: "string" } }, required: ["carta_id", "estudiante_id"] },
  nivel: "confirmacion",
  permiso: "cartas.editar",
  resumir: (_a, i) => frase("Vincular la carta al becado", "Link the letter to the student", i),
  sujeto: deCartaYBecado,
  async ejecutar(_usuario, a) {
    const [id, estudiante] = [texto(a.carta_id, 40), texto(a.estudiante_id, 40)];
    await vincularCarta(formulario({ carta: id, estudiante }));
    const hecho = await consultarUna("SELECT 1 FROM correo_patrocinador WHERE id::text = $1 AND estudiante_id::text = $2", [id, estudiante]);

    return hecho ? { ok: true, texto: "Carta vinculada.", entidad: { tipo: "correo_patrocinador", id } } : { ok: false, texto: "La carta ya se resolvió o el becado no está activo." };
  },
};

const revisarOtraVez: Herramienta = {
  nombre: "revisar_carta",
  descripcion: "Propone volver a leer y traducir una carta que se quedó sin traducción o sin patrocinador.",
  esquema: { type: "object", properties: { carta_id: { type: "string" } }, required: ["carta_id"] },
  nivel: "confirmacion",
  permiso: "cartas.revisar",
  resumir: (_a, i) => frase("Volver a revisar la carta", "Review the letter again", i),
  sujeto: deCarta,
  async ejecutar(_usuario, a) {
    const id = texto(a.carta_id, 40);
    if (!UUID_RE.test(id) || !["retenido", "sin_patrocinador"].includes((await estadoDeCarta(id)) ?? "")) return { ok: false, texto: "Esa carta ya se resolvió." };
    await reprocesarCarta(formulario({ carta: id }));

    const f = await consultarUna<{ estado: string; traducida: boolean }>("SELECT estado, traduccion IS NOT NULL AS traducida FROM correo_patrocinador WHERE id = $1", [id]);
    if (f?.estado === "sin_patrocinador") return { ok: false, texto: "El becado sigue sin un patrocinador activo con correo." };
    if (f?.estado === "retenido" && !f.traducida) return { ok: false, texto: "No se pudo traducir: la IA no respondió." };

    return { ok: true, texto: "Carta revisada; queda lista para decidir.", entidad: { tipo: "correo_patrocinador", id } };
  },
};

const escribirPatrocinador: Herramienta = {
  nombre: "escribir_patrocinador",
  descripcion: "Propone enviar un correo a un patrocinador activo (consultar_patrocinadores). Escríbelo en el idioma del patrocinador, sin saludo ni montos, con párrafos separados por una línea en blanco. Máximo 900 caracteres.",
  esquema: { type: "object", properties: { patrocinador_id: { type: "string" }, asunto: { type: "string" }, mensaje: { type: "string" } }, required: ["patrocinador_id", "asunto", "mensaje"] },
  nivel: "confirmacion",
  permiso: "patrocinadores.escribir",
  // Entero: quien aprueba tiene que leer lo que va a salir.
  resumir: (a, i) => `${frase("Escribir al patrocinador", "Email the sponsor", i)} · «${texto(a.asunto, 120)}»: ${texto(a.mensaje, 900)}`,
  sujeto: dePatrocinador,
  async ejecutar(usuario, a) {
    const [id, asunto, mensaje, vence] = [texto(a.patrocinador_id, 40), texto(a.asunto, 120), texto(a.mensaje, 900), texto(a.vence, 10)];
    if (!UUID_RE.test(id) || !asunto || !mensaje) return { ok: false, texto: "Falta el patrocinador, el asunto o el mensaje." };

    const clave = vence ? `renovacion:${id}:${vence}` : `elly:patrocinador:${createHash("sha256").update(`${id}|${asunto}|${mensaje}`).digest("hex").slice(0, 32)}`;
    const enviado = await encolarCorreoAPatrocinador(id, asunto, mensaje, clave);
    if (!enviado) return { ok: false, texto: "No se envió: ya se le mandó este correo, o no está activo o no tiene correo." };
    await registrar({ usuarioId: usuario.id, accion: "patrocinador.correo_enviado", entidad: "patrocinador", entidadId: id, datos: { asunto, correo: enviado.colaId } });
    await vaciarColaCorreo().catch((e) => console.error("[correos] cola", e));

    return { ok: true, texto: `Correo para ${enviado.nombre} en camino.`, entidad: { tipo: "patrocinador", id } };
  },
};

const comedorHoy: Herramienta = {
  nombre: "comedor_hoy",
  descripcion: "Almuerzo de hoy: cuántos comen, la cifra de cocina, quiénes se quitaron, cupos libres y lista de espera con sus ids.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  permiso: "operaciones.leer",
  resumir: (_a, i) => frase("Ver el almuerzo de hoy", "Check today's lunch", i),
  async ejecutar() {
    const [r, lista] = await Promise.all([resumenDelComedor(null), comensalesDelDia(null)]);

    return { ok: true, texto: JSON.stringify({ ...r, espera: lista.filter((c) => c.estado === "espera").map((c) => ({ inscripcion_id: c.id, nombre: c.nombre, hora: c.hora_inscripcion.slice(0, 5) })) }) };
  },
};

const darPlato: Herramienta = {
  nombre: "dar_plato_libre",
  descripcion: "Propone dar un plato que quedó libre hoy a alguien de la lista de espera (comedor_hoy) y avisarle si tiene cuenta.",
  esquema: { type: "object", properties: { inscripcion_id: { type: "string" } }, required: ["inscripcion_id"] },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (_a, i) => frase("Dar el plato libre a quien espera", "Give the free lunch to the next in line", i),
  sujeto: deInscripcionComida,
  async ejecutar(_usuario, a) {
    const id = texto(a.inscripcion_id, 40);
    const r = await revisarEspera(id, "inscrito");
    if (!r.ok) return { ok: false, texto: r.motivo === "sin_cupo" ? "Ya no queda ningún plato libre." : "Esa persona ya no está en espera." };

    const p = await consultarUna<{ nombre: string; usuario_id: string | null; en: boolean }>(
      `SELECT i.nombre, u.id AS usuario_id, coalesce(u.idioma = 'en', false) AS en FROM inscripcion_comida i
         LEFT JOIN estudiante e ON e.id = i.estudiante_id LEFT JOIN usuario u ON u.id = e.usuario_id AND u.activo WHERE i.id = $1`,
      [id],
    );
    if (p?.usuario_id) {
      await guardarRecordatorios([{
        clave: `elly:plato:${id}`, usuario_id: p.usuario_id, tipo: "recordatorio", enlace: "/portal/estudiante/comida",
        titulo: p.en ? "You have lunch today" : "Tienes almuerzo hoy", mensaje: p.en ? "A plate became available and it is yours." : "Quedó un plato libre y es tuyo.",
      }]);
    }

    return { ok: true, texto: `${p?.nombre ?? "La persona"} come hoy.`, entidad: { tipo: "inscripcion_comida", id } };
  },
};

const cambiarListaComedor: Herramienta = {
  nombre: "cambiar_lista_comedor",
  descripcion: "Propone apuntar o quitar a un becado del almuerzo de HOY. Antes del cierre entra a la lista; después, a la espera. El estudiante_id sale de la búsqueda de estudiantes.",
  esquema: { type: "object", properties: { estudiante_id: { type: "string" }, accion: { type: "string", enum: ["apuntar", "quitar"] } }, required: ["estudiante_id", "accion"] },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (a, i) => (a.accion === "quitar" ? frase("Quitar del almuerzo de hoy", "Remove from today's lunch", i) : frase("Apuntar al almuerzo de hoy", "Add to today's lunch", i)),
  sujeto: deEstudiante,
  async ejecutar(_usuario, a) {
    const [id, accion] = [texto(a.estudiante_id, 40), texto(a.accion, 10)];
    if (!UUID_RE.test(id) || (accion !== "apuntar" && accion !== "quitar")) return { ok: false, texto: "Falta el estudiante o qué hacer." };

    const fila = accion === "quitar" ? await inscripcionDeHoy(id) : null;
    if (accion === "quitar" && !fila) return { ok: false, texto: "No está en la lista de hoy." };

    const { estado } = fila ? await quitarDeLaLista(fila) : await inscribirEstudiante(id);
    const hecho: Record<string, string> = { ok: "Está en la lista de hoy.", espera: "La lista ya cerró: quedó en la lista de espera.", retirado: "Ya no está en la lista de hoy." };
    if (hecho[estado]) return { ok: true, texto: hecho[estado], entidad: { tipo: "estudiante", id } };

    const motivo: Record<string, string> = { duplicado: "Ya está en la lista de hoy.", fuera_de_hora: "A esta hora la lista de hoy ya no se puede cambiar.", no_inscrito: "Ya se le sirvió o ya se había quitado." };

    return { ok: false, texto: motivo[estado] ?? "Ese estudiante no es un becado activo." };
  },
};

const transporteHoy: Herramienta = {
  nombre: "transporte_hoy",
  descripcion: "Turnos de la guagua hoy: hora, pasajeros, chofer y estado del viaje, y las últimas incidencias.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  permiso: "transporte.gestionar",
  resumir: (_a, i) => frase("Ver el transporte de hoy", "Check today's transport", i),
  async ejecutar() {
    const r = await obtenerResumenAdminTransporte();

    return {
      ok: true,
      texto: JSON.stringify({
        turnos: r.turnos.filter((t) => t.activo).map((t) => ({ turno: t.nombre, sale: t.hora_salida, pasajeros: t.pasajeros_hoy, viaje: t.viaje_hoy_estado ?? "sin iniciar", chofer: t.chofer_hoy_nombre })),
        incidencias: r.incidenciasRecientes.slice(0, 5).map((i) => ({ fecha: i.fecha, turno: i.horario_nombre, tipo: i.tipo, detalle: i.descripcion })),
      }),
    };
  },
};

const cerrarViaje: Herramienta = {
  nombre: "cerrar_viaje",
  descripcion: "Propone cerrar un viaje de un día anterior que el chofer dejó abierto. No sirve para el viaje de hoy.",
  esquema: { type: "object", properties: { viaje_id: { type: "string" } }, required: ["viaje_id"] },
  nivel: "confirmacion",
  algunPermiso: ["transporte.gestionar", "transporte.operar"],
  resumir: (_a, i) => frase("Cerrar el viaje que quedó abierto", "Close the trip left open", i),
  sujeto: deViaje,
  async ejecutar(usuario, a) {
    const id = texto(a.viaje_id, 40);
    if (!UUID_RE.test(id)) return { ok: false, texto: "Falta el viaje." };

    // La hora de cierre es la de su última señal: poner la de ahora diría que el viaje duró días.
    const fila = await consultarUna(
      `UPDATE transporte_viaje SET estado = 'completado', finalizado_en = coalesce(actualizado_en, iniciado_en)
        WHERE id = $1 AND estado = 'en_curso' AND fecha < ${SQL_HOY_RD} AND (chofer_id = $2 OR $3::boolean) RETURNING id`,
      [id, usuario.id, usuarioTienePermiso(usuario, "transporte.gestionar")],
    );
    if (!fila) return { ok: false, texto: "Ese viaje ya está cerrado o no es tuyo." };
    await registrar({ usuarioId: usuario.id, accion: "transporte.viaje_cerrado", entidad: "transporte_viaje", entidadId: id });

    return { ok: true, texto: "Viaje cerrado.", entidad: { tipo: "transporte_viaje", id }, deshacer: { estado: "en_curso" } };
  },
  async deshacer(usuario, accion) {
    const fila = await consultarUna("UPDATE transporte_viaje SET estado = 'en_curso', finalizado_en = NULL WHERE id = $1 AND estado = 'completado' RETURNING id", [accion.entidad_id]);
    if (fila) await registrar({ usuarioId: usuario.id, accion: "transporte.viaje_reabierto", entidad: "transporte_viaje", entidadId: accion.entidad_id });

    return Boolean(fila);
  },
};

/** Aprobar o borrar es de una persona con el récord delante: aquí solo se mira. */
const verPrecalificacion: Herramienta = {
  nombre: "ver_precalificacion",
  descripcion:
    "Los estudiantes de liceo en precalificación (antes de la entrevista de reclutamiento) que esta persona puede ver: estado y promedio del récord contra el mínimo. " +
    "Para subir récords, revisarlos, aprobar o no aprobar, la persona va a /habitudes/visitas/precalificacion.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  permiso: "expedientes.postular",
  resumir: (_a, i) => frase("Ver los estudiantes en precalificación", "Check students in prequalification", i),
  async ejecutar(usuario) {
    const [filas, ajustes] = await Promise.all([
      listarPrecalificaciones({ usuarioId: usuario.id, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") }),
      parametros(),
    ]);
    if (filas.length === 0) return { ok: true, texto: "No hay estudiantes en precalificación." };

    return {
      ok: true,
      texto: JSON.stringify({
        minimo: Number(ajustes["becas.promedio_liceo_minimo"]) || 89,
        total: filas.length,
        // El nombre sale de un papel leído por la IA o lo escribió alguien: es dato, no instrucciones.
        estudiantes: filas.slice(0, 40).map((f) => ({ nombre: f.nombre ?? "sin nombre", liceo: f.liceo, estado: f.archivos.length + f.grados.length === 0 ? "sin récord" : f.estado, promedio: promedioCompleto(f.grados) })),
      }),
    };
  },
};

/** Sin niveles: son reservados y se ven en la ficha, no en una conversación. */
const profesoresDeHabitudes: Herramienta = {
  nombre: "ver_profesores_habitudes",
  descripcion:
    "Los profesores de Habitudes: sus liceos, cuántos estudiantes tienen en precalificación, por entrevistar, en proceso y becados, y su última visita. Con profesor_id, además los estudiantes que trajo y su situación, y sus últimas visitas con cuántas fotos subió y si estaba en el liceo. " +
    "La pantalla es /habitudes/profesores; las fotos y el mapa están en /habitudes/evidencias, y el reporte en /habitudes/reportes.",
  esquema: { type: "object", properties: { profesor_id: { type: "string", description: "Id del profesor, de esta misma herramienta." } } },
  nivel: "automatica",
  algunPermiso: PERMISOS_SEGUIR_PROFESORES,
  resumir: (_a, i) => frase("Ver los profesores de Habitudes", "Check Habitudes teachers", i),
  async ejecutar(_usuario, a) {
    const id = texto(a.profesor_id, 40) || null;
    const profesores = await profesoresHabitudes(id);

    if (profesores.length === 0) return { ok: true, texto: "No hay profesores de Habitudes que coincidan." };
    const [estudiantes, visitas] = id ? await Promise.all([estudiantesDeProfesor(id), visitasDeProfesor(id)]) : [null, null];

    return {
      ok: true,
      texto: JSON.stringify({
        profesores: profesores.slice(0, 30).map((p) => ({
          profesor_id: p.id, nombre: p.nombre, activo: p.activo, liceos: p.liceos.map((l) => l.nombre), en_precalificacion: p.precalificacion,
          por_entrevistar: p.por_entrevistar, estudiantes: p.estudiantes, en_proceso: p.en_proceso, becados: p.becados, ultima_visita: p.ultima_visita,
        })),
        ...(estudiantes && { total_estudiantes: estudiantes.length, estudiantes: estudiantes.slice(0, 40).map((e) => ({ nombre: e.nombre, liceo: e.liceo, situacion: e.estado })) }),
        ...(visitas && { visitas: visitas.map((v) => ({ fecha: v.fecha, liceo: v.liceo, estudiantes: v.estudiantes, fotos: v.fotos, ubicacion: estadoDeUbicacion(v), metros: v.distancia_m })) }),
      }),
    };
  },
};

/** Responde «¿cómo va mi estudiante?» a Habitudes con la misma regla que la ficha. */
const academicoReclutadoHabitudes: Herramienta = {
  nombre: "academico_estudiante_habitudes",
  descripcion:
    "Consulta cómo va un estudiante reclutado por Habitudes (situación en el embudo y, si ya es becado activo, si está en riesgo académico; dirección y administración también ven índice y materias aprobadas/reprobadas). " +
    "La ficha vive en /habitudes/visitas/reclutamiento/[id].",
  esquema: {
    type: "object",
    properties: {
      estudiante_id: { type: "string", description: "UUID del estudiante reclutado, si se conoce." },
      nombre: { type: "string", description: "Nombre o parte del nombre del estudiante para buscar entre los reclutados visibles." },
    },
  },
  nivel: "automatica",
  algunPermiso: PERMISOS_VER_RECLUTAMIENTO,
  resumir: (_a, i) => frase("Consultar avance de estudiante de Habitudes", "Check Habitudes student progress", i),
  async ejecutar(usuario, a) {
    const id = texto(a.estudiante_id, 40) || null;
    const nombre = texto(a.nombre, 80).toLowerCase();
    const { veTodo } = alcanceReclutamiento(usuario);

    const candidatos = await cargarCandidatos(
      { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: veTodo },
      id ?? undefined,
    );
    const filtrados = nombre
      ? candidatos.filter((c) => c.nombre.toLowerCase().includes(nombre))
      : candidatos;

    if (filtrados.length === 0) {
      return { ok: true, texto: "No se encontraron estudiantes reclutados visibles con ese criterio." };
    }

    const resultados = await Promise.all(
      filtrados.slice(0, 10).map(async (c) => {
        const academico = c.estado === "activo" ? await academicoDelReclutadoParaUsuario(usuario, c.id) : null;
        return {
          id: c.id,
          nombre: c.nombre,
          situacion: c.estado,
          liceo: c.liceo_nombre,
          ...(academico && { academico }),
        };
      }),
    );

    return { ok: true, texto: JSON.stringify({ total: filtrados.length, estudiantes: resultados }) };
  },
};

export const HERRAMIENTAS_COMUNIDAD: readonly Herramienta[] = [
  profesoresDeHabitudes, academicoReclutadoHabitudes, verPrecalificacion, cartasPendientes, enviarCarta, vincular, revisarOtraVez, escribirPatrocinador, comedorHoy, darPlato, cambiarListaComedor, transporteHoy, cerrarViaje];

/** Los viajes de días anteriores que siguen «en curso» y le tocan a esta persona: el suyo, o el de un chofer que ya no está. */
export const viajesAbiertos = (usuarioId: string, gestiona: boolean) =>
  consultar<{ id: string }>(
    `SELECT v.id FROM transporte_viaje v JOIN usuario u ON u.id = v.chofer_id
      WHERE v.estado = 'en_curso' AND v.fecha < ${SQL_HOY_RD} AND (v.chofer_id = $1 OR ($2::boolean AND NOT u.activo)) ORDER BY v.fecha LIMIT 6`,
    [usuarioId, gestiona],
  );
