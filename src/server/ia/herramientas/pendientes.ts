import { registrar } from "@/lib/auditoria";
import { consultarUna } from "@/lib/db";
import { usuariosAsignables } from "@/server/operaciones/consultas";
import { marcarServicio } from "@/server/bienestar/acciones";
import { esRequisito, recordarRequisito } from "@/server/bienestar/recordar-requisitos";
import { mesLargo } from "@/lib/fechas";
import { MAXIMO_REUNION, MES_SERVICIO } from "@/lib/servicio-mensual";
import { configuracionDelMes, guardarReunionMensual } from "@/server/bienestar/reunion-mensual-acciones";
import { operarActivo } from "@/server/inventario/acciones";
import { reasignarTarea } from "@/server/prioridades/acciones";
import { itemsDePrioridad } from "@/server/prioridades/motor";
import { usuarioSesionDe } from "@/server/prioridades/suplantar";

import { deActivo, deEstudiante, deReasignacion } from "./sujetos";
import type { Herramienta } from "./tipos";
import { FECHA, UUID_RE, formulario, frase, texto } from "./util";

/**
 * Lo que convierte a Elly en quien hace el trabajo: ve la MISMA lista que Inicio (el motor de prioridades, no una
 * consulta aparte que se contradiga con él) y tiene con qué resolver sus puntos. Escribir sigue pidiendo el visto
 * bueno de la persona, y las server actions vuelven a exigir su permiso.
 */

const misPendientes: Herramienta = {
  nombre: "mis_pendientes",
  descripcion:
    "Lista TODO lo que la persona tiene pendiente hoy en el portal, ya ordenado por urgencia: solicitudes, tareas, expedientes, clases, inventario, servicios. Úsala cuando pregunte qué tiene que hacer, por dónde empezar, o te pida que lo resuelvas tú. Cada punto trae el id de su entidad si se puede actuar sobre ella.",
  esquema: { type: "object", properties: {} },
  nivel: "automatica",
  soloPersonal: true,
  resumir: (_a, i) => frase("Revisar tus pendientes", "Check your to-dos", i),
  async ejecutar(usuario) {
    const sesion = await usuarioSesionDe(usuario.id);

    if (!sesion) return { ok: false, texto: "No se encontró la cuenta." };

    // El rol y los permisos son los de la sesión (puede ser «Ver como»), no los de la ficha.
    const items = await itemsDePrioridad({ ...sesion, rol: usuario.rol, rolReal: usuario.rolReal ?? sesion.rolReal, excepciones: [...(usuario.excepciones ?? [])], permisosRol: usuario.permisosRol ? [...usuario.permisosRol] : sesion.permisosRol }, { sinCache: true });

    if (items.length === 0) return { ok: true, texto: "No tiene nada pendiente." };

    const lista = [...items].sort((a, b) => b.score - a.score).slice(0, 25);

    return {
      ok: true,
      texto: JSON.stringify({
        total: items.length,
        pendientes: lista.map((i) => ({
          que: i.titulo,
          detalle: i.contexto,
          urgencia: i.severidad,
          vence: i.venceEn?.toISOString().slice(0, 10),
          espera_a: i.esperandoA,
          entidad: i.entidad ?? { tipo: i.tipo, id: i.id.split(":").find((p) => UUID_RE.test(p)) },
          pantalla: i.href,
        })),
      }),
    };
  },
};

const buscarPersonal: Herramienta = {
  nombre: "buscar_personal",
  descripcion: "Busca a alguien del equipo por nombre y devuelve su id, para asignarle una tarea o entregarle un activo.",
  esquema: { type: "object", properties: { texto: { type: "string", description: "Parte del nombre." } }, required: ["texto"] },
  nivel: "automatica",
  soloPersonal: true,
  algunPermiso: ["operaciones.escribir", "inventario.escribir"],
  resumir: (a, i) => frase(`Buscar a ${texto(a.texto, 40)}`, `Find ${texto(a.texto, 40)}`, i),
  async ejecutar(_usuario, a) {
    const llano = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const q = llano(texto(a.texto, 60));
    const filas = (await usuariosAsignables()).filter((p) => q && llano(p.nombre).includes(q)).slice(0, 10);

    return { ok: true, texto: filas.length ? JSON.stringify(filas.map(({ id, nombre }) => ({ id, nombre }))) : "Nadie del equipo con ese nombre." };
  },
};

const reasignar: Herramienta = {
  nombre: "reasignar_tarea",
  descripcion: "Propone pasar una tarea de una persona a otra. `de` es quien la tiene; si se omite, es la persona que pregunta.",
  esquema: {
    type: "object",
    properties: {
      tarea_id: { type: "string", description: "UUID de la tarea." },
      de: { type: "string", description: "UUID de quien la tiene. Opcional." },
      a: { type: "string", description: "UUID de quien la recibe (buscar_personal)." },
    },
    required: ["tarea_id", "a"],
  },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (_a, i) => frase("Pasar la tarea", "Hand over the task", i),
  sujeto: deReasignacion,
  async ejecutar(usuario, a) {
    const [tarea, de, para] = [texto(a.tarea_id, 40), texto(a.de, 40) || usuario.id, texto(a.a, 40)];
    const r = await reasignarTarea(tarea, de, para);

    if (!r.ok) return { ok: false, texto: `No se pudo pasar la tarea (${r.error}).` };

    const quien = await consultarUna<{ nombre: string }>("SELECT nombre FROM usuario WHERE id = $1", [para]);

    return { ok: true, texto: `La tarea la tiene ahora ${quien?.nombre ?? "la persona elegida"}.`, entidad: { tipo: "tarea", id: tarea }, deshacer: { de: para, a: de } };
  },
  async deshacer(_usuario, accion) {
    const { de, a } = (accion.deshacer ?? {}) as { de?: string; a?: string };

    return Boolean(accion.entidad_id && de && a && (await reasignarTarea(accion.entidad_id, de, a)).ok);
  },
};

const marcarRequisitos: Herramienta = {
  nombre: "marcar_requisitos_mes",
  descripcion: "Propone registrar si un becado hizo su servicio del mes o asistió a la reunión mensual. Solo cambia lo que se indique.",
  esquema: {
    type: "object",
    properties: {
      estudiante_id: { type: "string", description: "UUID del estudiante (buscar_estudiantes)." },
      mes: { type: "string", description: "Mes en formato AAAA-MM." },
      servicio: { type: "boolean", description: "Hizo el servicio. Omitir si no se habló de eso." },
      reunion: { type: "boolean", description: "Asistió a la reunión. Omitir si no se habló de eso." },
    },
    required: ["estudiante_id", "mes"],
  },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (a, i) => {
    const parte = (v: unknown, es: string, en: string) => (typeof v === "boolean" ? [frase(`${es}: ${v ? "sí" : "no"}`, `${en}: ${v ? "yes" : "no"}`, i)] : []);
    const que = [...parte(a.servicio, "servicio", "service"), ...parte(a.reunion, "reunión", "meeting")].join(", ");

    return `${texto(a.mes, 7)} · ${que}`;
  },
  sujeto: deEstudiante,
  async ejecutar(_usuario, a) {
    if (typeof a.servicio !== "boolean" && typeof a.reunion !== "boolean") return { ok: false, texto: "Falta decir si es el servicio, la reunión o los dos." };

    const id = texto(a.estudiante_id, 40);
    const si = (v: unknown) => (typeof v === "boolean" ? (v ? "1" : "0") : undefined);
    const { estado } = await marcarServicio({ estado: "inicial" }, formulario({ estudiante: id, mes: texto(a.mes, 7), servicio: si(a.servicio), reunion: si(a.reunion) }));

    return estado === "ok"
      ? { ok: true, texto: "Requisitos del mes registrados.", entidad: { tipo: "estudiante", id } }
      : { ok: false, texto: `No se pudo registrar (${estado}).` };
  },
};

const configurarReunionMensual: Herramienta = {
  nombre: "configurar_reunion_mensual",
  descripcion:
    "Propone fijar, mover o cancelar la reunión mensual de TODA la Fundación de un mes. Lo que no se indique se queda como está. " +
    "Al moverla o cancelarla se avisa a todas las cuentas. El flyer se sube desde el Calendario, no por aquí.",
  esquema: {
    type: "object",
    properties: {
      mes: { type: "string", description: "El mes al que cuenta, AAAA-MM. La de diciembre sigue siendo de diciembre aunque se celebre en enero." },
      cancelar: { type: "boolean", description: "true: ese mes no hay reunión." },
      fecha: { ...FECHA, description: "Día en que se celebra, AAAA-MM-DD: en ese mes o en el siguiente." },
      hora: { type: "string", description: "HH:MM en 24 horas." },
      lugar: { type: "string" },
      descripcion: { type: "string" },
    },
    required: ["mes"],
  },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (a, i) => {
    const mes = mesLargo(texto(a.mes, 7), i);

    if (a.cancelar === true) return frase(`Cancelar la reunión mensual de ${mes} y avisar a todos`, `Cancel the ${mes} monthly meeting and notify everyone`, i);
    const datos = [texto(a.fecha, 10), texto(a.hora, 5), texto(a.lugar, 80), texto(a.descripcion, 80)].filter(Boolean).join(" · ");

    return frase(`Reunión mensual de ${mes}: ${datos}. Si cambia el día, la hora o el lugar, se avisa a todos`, `${mes} monthly meeting: ${datos}. Everyone is notified if the day, time or place changes`, i);
  },
  async ejecutar(_usuario, a) {
    const mes = texto(a.mes, 7);

    if (!MES_SERVICIO.test(mes)) return { ok: false, texto: "Falta el mes en formato AAAA-MM." };
    const actual = await configuracionDelMes(mes);

    if (!actual) return { ok: false, texto: "No tienes permiso para configurar la reunión mensual." };
    const o = (nuevo: string, antes: string | null) => nuevo || antes || "";
    const { estado } = await guardarReunionMensual(
      { estado: "inicial" },
      formulario({
        mes,
        sin_reunion: a.cancelar === true || (actual.sin_reunion && !texto(a.fecha, 10)) ? "1" : "",
        reunion_fecha: o(texto(a.fecha, 10), actual.reunion_fecha),
        reunion_hora: o(texto(a.hora, 5), actual.reunion_hora),
        reunion_lugar: o(texto(a.lugar, MAXIMO_REUNION.lugar), actual.reunion_lugar),
        descripcion: o(texto(a.descripcion, MAXIMO_REUNION.descripcion), actual.descripcion),
        flyer_alt: actual.flyer_alt ?? "",
        servicio_limite: actual.servicio_limite ?? "",
      }),
    );

    if (estado === "fecha") return { ok: false, texto: "Esa fecha no vale: tiene que ser de ese mes o del siguiente." };

    return estado === "ok" ? { ok: true, texto: a.cancelar === true ? "Reunión cancelada; se avisó a todos si estaba por celebrarse." : "Reunión mensual guardada." } : { ok: false, texto: `No se pudo guardar (${estado}).` };
  },
};

const recordarRequisitos: Herramienta = {
  nombre: "recordar_requisito_mes",
  descripcion: "Propone escribir por el portal a TODOS los becados a los que les falta el servicio o la reunión de un mes y no tienen excusa. A nadie le llega dos veces.",
  esquema: {
    type: "object",
    properties: { que: { type: "string", enum: ["servicio", "reunion"] }, mes: { type: "string", description: "Mes en formato AAAA-MM." } },
    required: ["que", "mes"],
  },
  nivel: "confirmacion",
  permiso: "operaciones.escribir",
  resumir: (a, i) => {
    const mes = mesLargo(texto(a.mes, 7), i);

    return a.que === "reunion" ? frase(`Escribir a los becados que faltaron a la reunión de ${mes}`, `Write to students who missed the ${mes} meeting`, i) : frase(`Escribir a los becados sin servicio de ${mes}`, `Write to students without service for ${mes}`, i);
  },
  async ejecutar(usuario, a) {
    const mes = texto(a.mes, 7);

    if (!esRequisito(a.que) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { ok: false, texto: "Falta el requisito o el mes." };

    const n = await recordarRequisito(a.que, mes);
    await registrar({ usuarioId: usuario.id, accion: "servicio.recordado", entidad: "registro_servicio", datos: { que: a.que, mes, personas: n } });

    return { ok: true, texto: n === 0 ? "No quedaba nadie por avisar." : `Mensaje enviado a ${n} ${n === 1 ? "becado" : "becados"}.` };
  },
};

const OPERACIONES = { prestar: ["Prestar", "Lend"], devolver: ["Registrar la devolución de", "Return"], mantenimiento: ["Mandar a mantenimiento", "Send to maintenance"], custodio: ["Cambiar el responsable de", "Change custodian of"] } as const;

const moverActivo: Herramienta = {
  nombre: "mover_activo",
  // La baja se queda fuera: no tiene vuelta atrás desde aquí.
  descripcion: "Propone prestar un activo, registrar su devolución, mandarlo a mantenimiento o cambiar su responsable. No da de baja.",
  esquema: {
    type: "object",
    properties: {
      activo_id: { type: "string", description: "UUID del activo (consultar_inventario)." },
      operacion: { type: "string", enum: Object.keys(OPERACIONES) },
      responsable_id: { type: "string", description: "UUID de quien lo recibe (buscar_personal). Obligatorio al prestar o cambiar responsable." },
      devolucion: { ...FECHA, description: "Fecha de devolución AAAA-MM-DD. Opcional, al prestar o mandar a mantenimiento." },
      nota: { type: "string" },
    },
    required: ["activo_id", "operacion"],
  },
  nivel: "confirmacion",
  permiso: "inventario.escribir",
  resumir: (a, i) => {
    const [es, en] = OPERACIONES[a.operacion as keyof typeof OPERACIONES] ?? ["Mover", "Move"];

    return frase(es, en, i);
  },
  sujeto: deActivo,
  async ejecutar(_usuario, a) {
    const operacion = texto(a.operacion, 20);
    const id = texto(a.activo_id, 40);

    if (!(operacion in OPERACIONES)) return { ok: false, texto: "Esa operación no se hace desde aquí." };

    const { estado } = await operarActivo(
      { estado: "inicial" },
      formulario({ id, operacion, responsable: texto(a.responsable_id, 40), devolucion: texto(a.devolucion, 10), nota: texto(a.nota, 400) }),
    );

    return estado === "ok" ? { ok: true, texto: "Inventario actualizado.", entidad: { tipo: "inventario_activo", id } } : { ok: false, texto: `No se pudo hacer (${estado}).` };
  },
};

export const HERRAMIENTAS_PENDIENTES: readonly Herramienta[] = [misPendientes, buscarPersonal, reasignar, marcarRequisitos, configurarReunionMensual, recordarRequisitos, moverActivo];
