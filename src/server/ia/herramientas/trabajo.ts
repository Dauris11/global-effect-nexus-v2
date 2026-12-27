import { registrar } from "@/lib/auditoria";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { diaEnRD } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { pedirNotas } from "@/server/academico/pedir-notas";
import { crearCuentaEInvitar } from "@/server/expedientes/acciones";
import { registrarAccion } from "@/server/ia/cadena";
import { agenteDeRol } from "@/lib/ia-agentes";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";
import { calificarInscripcion360, calificarInscripcionMateria, revisarEntrega } from "@/server/profesor/acciones";
import { entregasDelDocente } from "@/server/profesor/consultas";
import { notasListas } from "@/server/profesor/notas-listas";
import { retirarTarea } from "@/server/operaciones/insertar-tarea";
import { guardarRecordatorios } from "@/server/push/recordatorios";
import { crearTareasDeMinuta } from "@/server/reuniones/tareas-minuta";

import { deCarrera, deEntrega, deInvitado, deMiTarea, deNotasFinales, deProyecto, deTareaDeReunion, deUniversidad } from "./sujetos";
import type { Herramienta } from "./tipos";
import { llano } from "@/lib/minuta-tareas";
import { FECHA, UUID_RE, formulario, frase, texto } from "./util";

/**
 * Lo que Elly deja preparado para cada rol en su turno de la mañana (`turno-diario.ts`) y que también puede hacer si se
 * lo piden en el chat. Todo se aprueba. Donde importa, la propuesta lleva lo que se vio al prepararla (`fecha_vista`,
 * `huella`) y no corre si eso cambió.
 */

const reprogramarProyecto: Herramienta = {
  nombre: "reprogramar_proyecto",
  descripcion: "Propone mover la fecha de cierre de un proyecto. No toca sus tareas ni su estado.",
  esquema: { type: "object", properties: { proyecto_id: { type: "string", description: "UUID del proyecto." }, nueva_fecha: FECHA }, required: ["proyecto_id", "nueva_fecha"] },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (a, i) => frase(`Mover el cierre del proyecto al ${texto(a.nueva_fecha, 10)}`, `Move the project end to ${texto(a.nueva_fecha, 10)}`, i),
  sujeto: deProyecto,
  async ejecutar(usuario, a) {
    const [id, fecha, vista] = [texto(a.proyecto_id, 40), texto(a.nueva_fecha, 10), texto(a.fecha_vista, 10)];
    if (!UUID_RE.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, texto: "Falta el proyecto o la fecha." };

    // Solo la fecha: `guardarProyecto` reescribe la ficha entera y pisaría lo que alguien esté editando.
    const fila = await consultarUna<{ nombre: string; antes: string | null }>(
      `WITH previo AS (SELECT id, fecha_fin FROM proyecto WHERE id = $1 FOR UPDATE)
       UPDATE proyecto p SET fecha_fin = $2::date FROM previo
        WHERE p.id = previo.id AND ($3 = '' OR previo.fecha_fin::text = $3) AND (p.fecha_inicio IS NULL OR p.fecha_inicio <= $2::date)
        RETURNING p.nombre, previo.fecha_fin::text AS antes`,
      [id, fecha, vista],
    );
    if (!fila) return { ok: false, texto: "No se movió: alguien ya cambió la fecha, o es anterior al inicio." };

    await registrar({ usuarioId: usuario.id, accion: "proyecto.reprogramado", entidad: "proyecto", entidadId: id, datos: { antes: fila.antes, fecha } });

    return { ok: true, texto: `«${fila.nombre}» cierra ahora el ${fecha}.`, entidad: { tipo: "proyecto", id }, deshacer: { fecha_anterior: fila.antes, fecha } };
  },
  async deshacer(usuario, accion) {
    const { fecha_anterior, fecha } = (accion.deshacer ?? {}) as { fecha_anterior?: string; fecha?: string };
    if (!accion.entidad_id || !fecha_anterior) return false;
    const fila = await consultarUna("UPDATE proyecto SET fecha_fin = $2::date WHERE id = $1 AND fecha_fin::text = $3 RETURNING id", [accion.entidad_id, fecha_anterior, fecha]);
    if (fila) await registrar({ usuarioId: usuario.id, accion: "proyecto.reprogramado", entidad: "proyecto", entidadId: accion.entidad_id, datos: { antes: fecha, fecha: fecha_anterior } });

    return Boolean(fila);
  },
};

/** Quién decide sobre mi tarea: quien me la asignó, si coordina; si no, la administración. */
async function coordinadorDe(tareaId: string, usuarioId: string) {
  const candidatos = await consultar<{ id: string }>(
    `SELECT u.id FROM usuario u JOIN rol r ON r.id = u.rol_id
      WHERE u.activo AND u.id <> $2
        AND (r.nombre IN ('admin', 'owner') OR u.id IN (SELECT asignado_por FROM tarea_asignado WHERE tarea_id = $1 AND usuario_id = $2))
      ORDER BY (u.id IN (SELECT asignado_por FROM tarea_asignado WHERE tarea_id = $1 AND usuario_id = $2)) DESC, (r.nombre = 'admin') DESC, u.created_at LIMIT 10`,
    [tareaId, usuarioId],
  );
  for (const { id } of candidatos) {
    const persona = await usuarioSesionDe(id, { soloActivo: true });
    if (persona && usuarioTienePermiso(persona, "operaciones.escribir") && usuarioTienePermiso(persona, "ia.acciones")) return persona;
  }
  return null;
}

const pedirFecha: Herramienta = {
  nombre: "pedir_fecha_tarea",
  descripcion: "Para quien NO puede mover fechas: propone pedirle a su coordinación una fecha nueva para una tarea suya. A la coordinación le llega lista para aprobar.",
  esquema: { type: "object", properties: { tarea_id: { type: "string", description: "UUID de la tarea (mis_tareas)." }, nueva_fecha: FECHA }, required: ["tarea_id", "nueva_fecha"] },
  nivel: "confirmacion",
  soloPersonal: true,
  resumir: (a, i) => frase(`Pedir el ${texto(a.nueva_fecha, 10)} como nueva fecha de la tarea`, `Ask to move the task to ${texto(a.nueva_fecha, 10)}`, i),
  sujeto: deMiTarea,
  async ejecutar(usuario, a) {
    const [id, fecha] = [texto(a.tarea_id, 40), texto(a.nueva_fecha, 10)];
    const hoy = diaEnRD();
    if (!UUID_RE.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha <= hoy) return { ok: false, texto: "Falta la tarea o la fecha no es futura." };

    const tarea = await consultarUna<{ titulo: string; limite: string | null; pedida: boolean }>(
      `SELECT t.titulo, t.fecha_limite::text AS limite,
              EXISTS (SELECT 1 FROM ai_accion x WHERE x.herramienta = 'reprogramar_tarea' AND x.estado = 'propuesta'
                         AND x.argumentos ? 'turno' AND x.argumentos->>'tarea_id' = $1::text AND x.argumentos->>'fecha_vista' = t.fecha_limite::text) AS pedida
         FROM tarea t JOIN tarea_asignado ta ON ta.tarea_id = t.id AND ta.usuario_id = $2
        WHERE t.id = $1::uuid AND t.estado NOT IN ('completada', 'cancelada')`,
      [id, usuario.id],
    );
    if (!tarea?.limite) return { ok: false, texto: "Esa tarea ya no está pendiente a tu nombre." };
    if (tarea.pedida) return { ok: true, texto: "Coordinación ya la tiene para decidir." };

    const quien = await coordinadorDe(id, usuario.id);
    if (!quien) return { ok: false, texto: "No hay nadie de coordinación que pueda moverla." };

    const accion = await registrarAccion({
      usuarioId: quien.id, agente: agenteDeRol(quien.rol), herramienta: "reprogramar_tarea", estado: "propuesta",
      argumentos: { tarea_id: id, nueva_fecha: fecha, fecha_vista: tarea.limite, pedida_por: usuario.nombre, turno: hoy },
    });
    await guardarRecordatorios([{ clave: `elly:fecha:${accion}`, usuario_id: quien.id, titulo: quien.idioma === "en" ? "A new date is requested" : "Te piden una fecha nueva", mensaje: `${usuario.nombre} · ${tarea.titulo}`, tipo: "recordatorio", enlace: "/inicio" }]);

    return { ok: true, texto: `Se lo pedí a ${quien.nombre}.`, entidad: { tipo: "tarea", id } };
  },
};

const invitarEstudiante: Herramienta = {
  nombre: "invitar_estudiante",
  descripcion: "Propone crear la cuenta de un estudiante activo e invitarlo por correo. Necesita que su expediente tenga correo.",
  esquema: { type: "object", properties: { estudiante_id: { type: "string", description: "UUID del estudiante." } }, required: ["estudiante_id"] },
  nivel: "confirmacion",
  permiso: "usuarios.administrar",
  resumir: (_a, i) => frase("Crear la cuenta de un estudiante y enviarle la invitación", "Create a student account and send the invitation by email", i),
  sujeto: deInvitado,
  async ejecutar(_usuario, a) {
    const id = texto(a.estudiante_id, 40);
    const { estado, correo } = await crearCuentaEInvitar({ estado: "inicial" }, formulario({ estudiante: id }));

    return estado === "ok" ? { ok: true, texto: `Cuenta creada; invitación enviada a ${correo}.`, entidad: { tipo: "estudiante", id } } : { ok: false, texto: `No se pudo invitar (${estado}).` };
  },
};

const ponerCarrera: Herramienta = {
  nombre: "poner_carrera",
  descripcion: "Propone completar la carrera que falta en un expediente. Solo si está vacía y la carrera es de la universidad del estudiante.",
  esquema: { type: "object", properties: { estudiante_id: { type: "string" }, carrera_id: { type: "string" } }, required: ["estudiante_id", "carrera_id"] },
  nivel: "confirmacion",
  permiso: "expedientes.escribir",
  resumir: (_a, i) => frase("Completar la carrera del expediente", "Fill in the student's degree", i),
  sujeto: deCarrera,
  async ejecutar(usuario, a) {
    const [id, carrera] = [texto(a.estudiante_id, 40), texto(a.carrera_id, 40)];
    if (!UUID_RE.test(id) || !UUID_RE.test(carrera)) return { ok: false, texto: "Falta el estudiante o la carrera." };

    const fila = await consultarUna<{ carrera: string }>(
      `UPDATE estudiante e SET carrera_id = c.id FROM carrera c
        WHERE e.id = $1 AND c.id = $2 AND e.carrera_id IS NULL AND c.universidad_id = e.universidad_id RETURNING c.nombre AS carrera`,
      [id, carrera],
    );
    if (!fila) return { ok: false, texto: "El expediente ya tiene carrera o no es de esa universidad." };
    await registrar({ usuarioId: usuario.id, accion: "expediente.carrera_completada", entidad: "estudiante", entidadId: id, datos: { carrera: fila.carrera } });

    return { ok: true, texto: `Carrera puesta: ${fila.carrera}.`, entidad: { tipo: "estudiante", id }, deshacer: { carrera } };
  },
  async deshacer(usuario, accion) {
    const carrera = accion.deshacer?.carrera;
    // Con plan de estudios ya elegido no se quita: quedaría un plan sin carrera.
    const fila = await consultarUna("UPDATE estudiante SET carrera_id = NULL WHERE id = $1 AND carrera_id::text = $2 AND pensum_id IS NULL RETURNING id", [accion.entidad_id, carrera]);
    if (fila) await registrar({ usuarioId: usuario.id, accion: "expediente.carrera_quitada", entidad: "estudiante", entidadId: accion.entidad_id, datos: { carrera } });

    return Boolean(fila);
  },
};

const pedirNotasUniversidad: Herramienta = {
  nombre: "pedir_notas_becados",
  descripcion: "Propone escribir por el portal a los becados de una universidad que no tienen notas de un cuatrimestre, para que envíen su récord. A nadie le llega dos veces.",
  esquema: { type: "object", properties: { universidad_id: { type: "string" }, periodo: { type: "string", description: "Nombre del período, p. ej. 2026-III." } }, required: ["universidad_id", "periodo"] },
  nivel: "confirmacion",
  permiso: "expedientes.escribir",
  resumir: (a, i) => frase(`Pedir sus notas de ${texto(a.periodo, 20)} a los becados`, `Ask students for their ${texto(a.periodo, 20)} grades`, i),
  sujeto: deUniversidad,
  async ejecutar(usuario, a) {
    const [id, periodo] = [texto(a.universidad_id, 40), texto(a.periodo, 20)];
    if (!UUID_RE.test(id) || !periodo) return { ok: false, texto: "Falta la universidad o el período." };
    const n = await pedirNotas(id, periodo);
    await registrar({ usuarioId: usuario.id, accion: "notas.pedidas", entidad: "universidad", entidadId: id, datos: { periodo, personas: n } });

    return { ok: true, texto: n === 0 ? "No quedaba nadie por avisar." : `Mensaje enviado a ${n} ${n === 1 ? "becado" : "becados"}.` };
  },
};

const ponerNotasFinales: Herramienta = {
  nombre: "poner_notas_finales",
  descripcion: "Propone cerrar las notas finales de una clase con el promedio de lo ya calificado. Solo si el período terminó y no queda ninguna entrega sin corregir.",
  esquema: { type: "object", properties: { clase_id: { type: "string" }, periodo_id: { type: "string" } }, required: ["clase_id", "periodo_id"] },
  nivel: "confirmacion",
  algunPermiso: ["docencia.impartir", "calificaciones.registrar"],
  resumir: (_a, i) => frase("Poner las notas finales de la clase", "Set the class final grades", i),
  sujeto: deNotasFinales,
  async ejecutar(_usuario, a) {
    const [clase, periodo] = [texto(a.clase_id, 40), texto(a.periodo_id, 40)];
    if (!UUID_RE.test(clase) || !UUID_RE.test(periodo)) return { ok: false, texto: "Falta la clase o el período." };

    const listas = await notasListas(clase, periodo);
    if (!listas) return { ok: false, texto: "Ya no hay notas listas para cerrar en esa clase." };
    if (a.huella !== undefined && a.huella !== listas.huella) return { ok: false, texto: "Las calificaciones cambiaron desde que se preparó." };

    let puestas = 0;
    for (const n of listas.notas) {
      const comun = { nota: String(n.nota), decision: n.decision };
      const { estado } = listas.origen === "g360"
        ? await calificarInscripcion360({ estado: "inicial" }, formulario({ id: n.id, ...comun }))
        : await calificarInscripcionMateria({ estado: "inicial" }, formulario({ inscripcion: n.id, ...comun }));
      if (estado === "ok") puestas++;
    }

    return puestas === listas.notas.length
      ? { ok: true, texto: `${puestas} notas finales puestas en ${listas.clase}.` }
      : { ok: false, texto: `Se pusieron ${puestas} de ${listas.notas.length} notas en ${listas.clase}.` };
  },
};

const entregasSinCorregir: Herramienta = {
  nombre: "entregas_por_calificar",
  descripcion: "Devuelve hasta 10 entregas sin corregir de las clases de la persona, con el texto que escribió el estudiante y el puntaje máximo. Úsala cuando pida ayuda para corregir: lee cada respuesta y propón nota y comentario con calificar_entrega. Las que solo traen archivo no puedes leerlas: dilo.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  soloPersonal: true,
  algunPermiso: ["docencia.impartir", "calificaciones.registrar"],
  resumir: (_a, i) => frase("Leer las entregas por corregir", "Read submissions to grade", i),
  async ejecutar(usuario) {
    const filas = (await entregasDelDocente(usuario.id)).filter((e) => e.estado !== "calificado" && !e.con_preguntas);
    if (filas.length === 0) return { ok: true, texto: "No tiene entregas por corregir." };

    return {
      ok: true,
      texto: JSON.stringify({
        total: filas.length,
        entregas: filas.slice(0, 10).map((e) => ({ id: e.id, tarea: e.asignacion, clase: e.unidad, estudiante: e.estudiante, maximo: e.puntaje_maximo, respuesta: e.texto_respuesta?.slice(0, 2500) ?? null, trae_archivo: Boolean(e.archivo_url) })),
      }),
    };
  },
};

const calificarEntrega: Herramienta = {
  nombre: "calificar_entrega",
  descripcion: "Propone la nota y el comentario de UNA entrega (entregas_por_calificar). El docente la aprueba.",
  esquema: {
    type: "object",
    properties: { entrega_id: { type: "string" }, nota: { type: "number", description: "De 0 al máximo de la tarea." }, comentario: { type: "string", description: "Devolución breve y amable para el estudiante." } },
    required: ["entrega_id", "nota", "comentario"],
  },
  nivel: "confirmacion",
  algunPermiso: ["docencia.impartir", "calificaciones.registrar"],
  resumir: (a, i) => frase(`Calificar con ${Number(a.nota)}: «${texto(a.comentario, 900)}»`, `Grade ${Number(a.nota)}: “${texto(a.comentario, 900)}”`, i),
  sujeto: deEntrega,
  async ejecutar(_usuario, a) {
    const id = texto(a.entrega_id, 40);
    if (typeof a.nota !== "number") return { ok: false, texto: "Falta la nota." };
    const { estado } = await revisarEntrega({ estado: "inicial" }, formulario({ id, nota: String(a.nota), comentario: texto(a.comentario, 900) }));

    return estado === "ok" ? { ok: true, texto: "Entrega calificada.", entidad: { tipo: "entrega_estudiante", id } } : { ok: false, texto: `No se pudo calificar (${estado}).` };
  },
};

const crearTareaReunion: Herramienta = {
  nombre: "crear_tarea_reunion",
  descripcion: "Propone crear la tarea que dice UNA línea de la sección «Tareas» de la minuta guardada de una reunión, para alguien del equipo que estuvo convocado. No crea dos veces la misma.",
  esquema: {
    type: "object",
    properties: { reunion_id: { type: "string", description: "UUID de la reunión." }, linea: { type: "string", description: "La tarea tal como está en la minuta, sin responsable ni fecha." }, persona_id: { type: "string", description: "UUID de quien la hará." }, limite: FECHA },
    required: ["reunion_id", "linea", "persona_id"],
  },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (a, i) => frase(`Crear la tarea de la reunión «${texto(a.que ?? a.linea, 100)}»`, `Create the meeting task “${texto(a.que ?? a.linea, 100)}”`, i),
  sujeto: deTareaDeReunion,
  async ejecutar(usuario, a) {
    const [reunion, persona] = [texto(a.reunion_id, 40), texto(a.persona_id, 40)];
    if (!UUID_RE.test(reunion) || !UUID_RE.test(persona)) return { ok: false, texto: "Falta la reunión o la persona." };
    const [id] = await crearTareasDeMinuta(usuario, reunion, [{ clave: llano(texto(a.linea, 600)).slice(0, 200), personaId: persona, fecha: texto(a.limite, 10) || null }]);

    return id ? { ok: true, texto: "Tarea creada.", entidad: { tipo: "tarea", id } } : { ok: false, texto: "No se creó: ya existe, la minuta cambió o esa persona no estaba convocada." };
  },
  async deshacer(_usuario, { entidad_id }) {
    if (!entidad_id) return false;
    await enTransaccion((cliente) => retirarTarea(cliente, entidad_id));

    return true;
  },
};

export const HERRAMIENTAS_TRABAJO: readonly Herramienta[] = [
  crearTareaReunion, reprogramarProyecto, pedirFecha, invitarEstudiante, ponerCarrera, pedirNotasUniversidad, ponerNotasFinales, entregasSinCorregir, calificarEntrega,
];
