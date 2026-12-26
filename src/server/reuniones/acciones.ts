"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { consultarUna, enTransaccion } from "@/lib/db";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import {
  PLATAFORMAS_REUNION,
  RECORDATORIOS_REUNION,
  REPETICIONES_REUNION,
  fechasDeSerie,
  type EstadoReunion,
  type ModalidadReunion,
  type PlataformaReunion,
  type RepeticionReunion,
  type TipoReunion,
} from "@/lib/reuniones";
import { enlaceSeguro, proveedorDeEnlace } from "@/lib/enlaces-llamada";
import { avisarConvocados } from "@/server/reuniones/avisos";
import { soltarInvitados } from "@/server/reuniones/invitados";
import { cerrarAsistencia } from "@/server/reuniones/sala";
import { prepararTareasDeMinuta } from "@/server/reuniones/tareas-minuta";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { programarDespachoPush } from "@/server/push/despacho";

export type CodigoErrorReunion =
  | "no_permitido"
  | "falta_titulo"
  | "fecha_invalida"
  | "hora_inicio_invalida"
  | "hora_fin_invalida"
  | "hora_orden_invalido"
  | "falta_id"
  | "falta_minuta"
  | "no_encontrada"
  | "sin_permiso_minuta"
  | "sin_permiso_modificar"
  | "sin_permiso_cancelar"
  | "error_agendar"
  | "error_iniciar"
  | "error_minuta"
  | "error_actualizar"
  | "error_cancelar"
  | "enlace_requerido"
  | "enlace_invalido"
  | "enlace_no_coincide"
  | "repeticion_invalida";

export type EstadoAccionReunion = {
  exito?: boolean;
  folio?: number;
  reunionId?: string;
  /** Las que salen de la minuta y todavía no se han creado. */
  tareas?: number;
  error?: CodigoErrorReunion;
};

/**
 * Una reunión virtual se une por la sala del portal (`nativa`, sin enlace) o por el enlace de su plataforma, que
 * tiene que ser https y de esa plataforma (un enlace de Zoom con «Meet» elegido confunde a todos). En la híbrida el
 * campo es el lugar o el enlace; si parece enlace, tiene que ser uno seguro.
 */
function validarLugarOEnlace(
  modalidad: string,
  valor: string,
  plataforma: PlataformaReunion | null,
): "enlace_requerido" | "enlace_invalido" | "enlace_no_coincide" | null {
  const pareceEnlace = /^[a-z]+:/i.test(valor);

  if (plataforma === "nativa" || modalidad === "presencial") {
    return pareceEnlace && !enlaceSeguro(valor) ? "enlace_invalido" : null;
  }
  if (modalidad === "virtual" && !valor) return "enlace_requerido";
  if ((modalidad === "virtual" || pareceEnlace) && valor) {
    const seguro = enlaceSeguro(valor);

    if (!seguro) return "enlace_invalido";
    if (plataforma && plataforma !== "otro" && proveedorDeEnlace(seguro) !== plataforma) return "enlace_no_coincide";
  }

  return null;
}

function leerPlataforma(modalidad: string, valor: FormDataEntryValue | null): PlataformaReunion | null {
  if (modalidad === "presencial") return null;
  const texto = String(valor ?? "");

  return (PLATAFORMAS_REUNION as readonly string[]).includes(texto) ? (texto as PlataformaReunion) : null;
}

/**
 * Agenda una nueva reunión institucional o tutoría.
 *
 * Accesible para cualquier rol con el permiso `reuniones.agendar`:
 * personal administrativo, directivo, docente, contabilidad, Habitudes y estudiantes.
 */
export async function agendarReunionAction(
  _previo: EstadoAccionReunion,
  formData: FormData
): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "reuniones.agendar")) {
    return { error: "no_permitido" };
  }

  const titulo = String(formData.get("titulo") ?? "").trim();
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const tipo = (String(formData.get("tipo") ?? "coordinacion")) as TipoReunion;
  const modalidad = (String(formData.get("modalidad") ?? "presencial")) as ModalidadReunion;
  const lugarOEnlace = String(formData.get("lugar_o_enlace") ?? "").trim();
  const fecha = String(formData.get("fecha") ?? "").trim();
  const horaInicio = String(formData.get("hora_inicio") ?? "").trim();
  const horaFin = String(formData.get("hora_fin") ?? "").trim();
  const estudianteId = String(formData.get("estudiante_id") ?? "").trim() || null;
  const participantesRaw = String(formData.get("participantes") ?? "[]").trim();
  const plataforma = leerPlataforma(modalidad, formData.get("plataforma"));
  const recordatorioTexto = Number(formData.get("recordatorio_min") ?? 15);
  const recordatorio = (RECORDATORIOS_REUNION as readonly number[]).includes(recordatorioTexto) ? recordatorioTexto : null;
  const agenda = String(formData.get("agenda") ?? "").trim().slice(0, 4000);
  const repeticionTexto = String(formData.get("repeticion") ?? "");
  const repeticion = (REPETICIONES_REUNION as readonly string[]).includes(repeticionTexto) ? (repeticionTexto as RepeticionReunion) : null;
  const repetirHasta = String(formData.get("repetir_hasta") ?? "").trim();

  if (!titulo) return { error: "falta_titulo" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "fecha_invalida" };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaInicio)) return { error: "hora_inicio_invalida" };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaFin)) return { error: "hora_fin_invalida" };
  if (horaFin <= horaInicio) return { error: "hora_orden_invalido" };
  const errorEnlace = validarLugarOEnlace(modalidad, lugarOEnlace, plataforma);
  if (errorEnlace) return { error: errorEnlace };
  // En la virtual de la sala nativa no hay lugar ni enlace que guardar.
  const lugarGuardado = plataforma === "nativa" && modalidad === "virtual" ? "" : lugarOEnlace;

  // La serie se crea entera ahora (el cron es diario y no puede ir creando las siguientes a tiempo).
  let fechas = [fecha];
  if (repeticion) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(repetirHasta) || repetirHasta <= fecha) return { error: "repeticion_invalida" };
    fechas = fechasDeSerie(fecha, repeticion, repetirHasta);
    if (fechas.length < 2) return { error: "repeticion_invalida" };
  }
  const serieId = repeticion ? crypto.randomUUID() : null;

  let participantesIds: { id: string; tipo: "personal" | "estudiante" }[] = [];
  try {
    participantesIds = JSON.parse(participantesRaw);
  } catch {
    participantesIds = [];
  }

  try {
    const resultado = await enTransaccion(async (cliente) => {
      let primera: { id: string; folio: number } | null = null;

      for (const dia of fechas) {
        // 1. Insertar reunión (una por fecha de la serie)
        const resReunion = await cliente.query<{ id: string; folio: number }>(
          `INSERT INTO reunion (
             titulo, descripcion, tipo, modalidad, lugar_o_enlace,
             fecha, hora_inicio, hora_fin, organizador_usuario_id,
             estudiante_id, estado, plataforma, recordatorio_min, serie_id, repeticion, agenda
           ) VALUES ($1, NULLIF($2, ''), $3, $4, NULLIF($5, ''), $6::date, $7::time, $8::time, $9, $10, 'programada',
                     $11, $12, $13, $14, NULLIF($15, ''))
           RETURNING id, folio`,
          [
            titulo,
            descripcion,
            tipo,
            modalidad,
            lugarGuardado,
            dia,
            horaInicio,
            horaFin,
            usuario.id,
            estudianteId,
            plataforma,
            recordatorio,
            serieId,
            repeticion,
            agenda,
          ]
        );

        const reunionDia = resReunion.rows[0];
        primera ??= reunionDia;

        // 2. Insertar al organizador como anfitrión
        await cliente.query(
          `INSERT INTO reunion_participante (
             reunion_id, usuario_id, estudiante_id, rol_en_reunion, asistencia
           ) VALUES ($1, $2, NULL, 'anfitrion', 'confirmada')
           ON CONFLICT DO NOTHING`,
          [reunionDia.id, usuario.id]
        );

        // 3. Si hay estudiante vinculado directamente, insertarlo como invitado
        if (estudianteId) {
          await cliente.query(
            `INSERT INTO reunion_participante (
               reunion_id, usuario_id, estudiante_id, rol_en_reunion, asistencia
             ) VALUES ($1, NULL, $2, 'invitado', 'confirmada')
             ON CONFLICT DO NOTHING`,
            [reunionDia.id, estudianteId]
          );
        }

        // 4. Insertar resto de participantes convocados
        for (const p of participantesIds) {
          if (!p.id || p.id === usuario.id || p.id === estudianteId) continue;
          const usuarioPartId = p.tipo === "personal" ? p.id : null;
          const estudiantePartId = p.tipo === "estudiante" ? p.id : null;

          await cliente.query(
            `INSERT INTO reunion_participante (
               reunion_id, usuario_id, estudiante_id, rol_en_reunion, asistencia
             ) VALUES ($1, $2, $3, 'participante', 'pendiente')
             ON CONFLICT DO NOTHING`,
            [reunionDia.id, usuarioPartId, estudiantePartId]
          );
        }
      }

      const nuevaReunion = primera!;

      // Un solo aviso (y un solo correo) por serie, no uno por fecha.
      await avisarConvocados(cliente, nuevaReunion.id, usuario.id, {
        clase: "convocada",
        ...(repeticion ? { serie: { total: fechas.length, repeticion, hasta: fechas.at(-1)! } } : {}),
      });

      return nuevaReunion;
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "reunion.agendada",
      entidad: "reunion",
      entidadId: resultado.id,
      datos: {
        folio: resultado.folio,
        titulo,
        fecha,
        horaInicio,
        modalidad,
        plataforma,
        repeticion,
        reuniones: fechas.length,
      },
    });

    revalidatePath("/[locale]/(portal)/calendario/reuniones", "page");
    revalidatePath("/[locale]/(portal)/calendario", "page");
    revalidatePath("/[locale]/(portal)/portal/estudiante/calendario", "page");
    programarDespachoCorreo();
    programarDespachoPush();

    return {
      exito: true,
      folio: resultado.folio,
      reunionId: resultado.id,
    };
  } catch (error) {
    console.error("[reuniones] error agendando reunión", error);
    return { error: "error_agendar" };
  }
}

/**
 * «Reunirse ahora»: abre una sala del portal ya en curso. El título es opcional: sin él lleva el nombre de quien la abre. No convoca a nadie; quien la abre entra y
 * comparte el enlace desde la sala. Fecha y hora salen de la base en hora de la Fundación, y pasadas las 11 de la noche
 * la hora de fin se queda en ese día.
 */
export async function reunirseAhoraAction(tituloPedido = ""): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();

  if (!usuarioTienePermiso(usuario, "reuniones.agendar")) return { error: "no_permitido" };

  try {
    const t = await getTranslations({ locale: await getLocale(), namespace: "avisosReunion" });
    const titulo = String(tituloPedido).trim().slice(0, 160) || t("tituloInstantanea", { nombre: usuario.nombre });
    const reunion = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<{ id: string; folio: number }>(
        `INSERT INTO reunion (titulo, tipo, modalidad, plataforma, fecha, hora_inicio, hora_fin, organizador_usuario_id, estado)
         SELECT $1, 'general', 'virtual', 'nativa', a::date, a::time,
                CASE WHEN a::time < '22:59' THEN a::time + interval '1 hour' ELSE '23:59:59'::time END, $2, 'en_curso'
           FROM (SELECT date_trunc('minute', now() AT TIME ZONE 'America/Santo_Domingo') AS a) x
         RETURNING id, folio`,
        [titulo, usuario.id],
      );

      await cliente.query(
        "INSERT INTO reunion_participante (reunion_id, usuario_id, rol_en_reunion, asistencia) VALUES ($1, $2, 'anfitrion', 'confirmada')",
        [rows[0].id, usuario.id],
      );

      return rows[0];
    });

    await registrar({ usuarioId: usuario.id, accion: "reunion.iniciada", entidad: "reunion", entidadId: reunion.id, datos: { folio: reunion.folio, titulo, instantanea: true } });
    revalidatePath("/[locale]/(portal)/calendario/reuniones", "page");
    revalidatePath("/[locale]/(portal)/calendario", "page");

    return { exito: true, folio: reunion.folio, reunionId: reunion.id };
  } catch (error) {
    console.error("[reuniones] error abriendo reunión instantánea", error);
    return { error: "error_iniciar" };
  }
}

/**
 * Guarda o actualiza la minuta y acuerdos de una reunión completada.
 */
export async function guardarMinutaReunionAction(
  _previo: EstadoAccionReunion,
  formData: FormData
): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();
  const reunionId = String(formData.get("reunion_id") ?? "").trim();
  const minuta = String(formData.get("minuta") ?? "").trim();
  const marcarRealizada = formData.get("marcar_realizada") === "true";
  const asistenciasRaw = String(formData.get("asistencias") ?? "{}").trim();

  if (!reunionId) return { error: "falta_id" };
  if (!minuta) return { error: "falta_minuta" };

  const reunion = await consultarUna<{
    id: string;
    organizador_usuario_id: string;
    titulo: string;
  }>("SELECT id, organizador_usuario_id, titulo FROM reunion WHERE id = $1", [reunionId]);

  if (!reunion) return { error: "no_encontrada" };

  // Comprobar permiso: gestor general, admin, o el propio anfitrión organizador
  const puedeGestionar =
    usuarioTienePermiso(usuario, "reuniones.gestionar") ||
    reunion.organizador_usuario_id === usuario.id;

  if (!puedeGestionar) {
    return { error: "sin_permiso_minuta" };
  }

  let asistenciasMap: Record<string, string> = {};
  try {
    asistenciasMap = JSON.parse(asistenciasRaw);
  } catch {
    asistenciasMap = {};
  }

  try {
    await enTransaccion(async (cliente) => {
      await cliente.query(
        `UPDATE reunion
            SET conclusiones_o_minuta = $2,
                estado = CASE WHEN $3 THEN 'realizada' ELSE estado END,
                actualizado_en = now()
          WHERE id = $1`,
        [reunionId, minuta, marcarRealizada]
      );

      // Actualizar asistencia de participantes si se envió
      for (const [partId, estadoAsistencia] of Object.entries(asistenciasMap)) {
        if (["asistio", "ausente", "justificada", "confirmada"].includes(estadoAsistencia)) {
          await cliente.query(
            `UPDATE reunion_participante
                SET asistencia_manual = asistencia_manual OR asistencia IS DISTINCT FROM $2,
                    asistencia = $2
              WHERE id = $1 AND reunion_id = $3`,
            [partId, estadoAsistencia, reunionId]
          );
        }
      }
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "reunion.minuta_guardada",
      entidad: "reunion",
      entidadId: reunionId,
      datos: {
        titulo: reunion.titulo,
        marcadaRealizada: marcarRealizada,
      },
    });

    revalidatePath("/[locale]/(portal)/calendario/reuniones", "page");
    revalidatePath("/[locale]/(portal)/calendario", "page");
    programarDespachoCorreo();

    // La minuta ya está guardada: si preparar las tareas falla, siguen en el acta para crearlas a mano.
    const tareas = await prepararTareasDeMinuta(usuario, reunionId).catch((error) => (console.error("[reuniones] tareas de la minuta", error), 0));

    return {
      exito: true,
      reunionId,
      tareas,
    };
  } catch (error) {
    console.error("[reuniones] error guardando minuta", error);
    return { error: "error_minuta" };
  }
}

/**
 * Modifica fecha, horario o sala de una reunión programada.
 */
export async function actualizarReunionAction(
  _previo: EstadoAccionReunion,
  formData: FormData
): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();
  const reunionId = String(formData.get("reunion_id") ?? "").trim();
  const fecha = String(formData.get("fecha") ?? "").trim();
  const horaInicio = String(formData.get("hora_inicio") ?? "").trim();
  const horaFin = String(formData.get("hora_fin") ?? "").trim();
  const lugarOEnlace = String(formData.get("lugar_o_enlace") ?? "").trim();
  const estado = String(formData.get("estado") ?? "programada") as EstadoReunion;

  if (!reunionId) return { error: "falta_id" };

  const reunion = await consultarUna<{
    id: string;
    organizador_usuario_id: string;
    modalidad: string;
    plataforma: PlataformaReunion | null;
  }>("SELECT id, organizador_usuario_id, modalidad, plataforma FROM reunion WHERE id = $1", [reunionId]);

  if (!reunion) return { error: "no_encontrada" };
  if (lugarOEnlace) {
    const errorEnlace = validarLugarOEnlace(reunion.modalidad, lugarOEnlace, reunion.plataforma);
    if (errorEnlace) return { error: errorEnlace };
  }

  const puedeGestionar =
    usuarioTienePermiso(usuario, "reuniones.gestionar") ||
    reunion.organizador_usuario_id === usuario.id;

  if (!puedeGestionar) {
    return { error: "sin_permiso_modificar" };
  }

  try {
    await enTransaccion(async (cliente) => {
      await cliente.query(
        `UPDATE reunion
            SET fecha = COALESCE(NULLIF($2, '')::date, fecha),
                hora_inicio = COALESCE(NULLIF($3, '')::time, hora_inicio),
                hora_fin = COALESCE(NULLIF($4, '')::time, hora_fin),
                lugar_o_enlace = COALESCE(NULLIF($5, ''), lugar_o_enlace),
                estado = $6,
                actualizado_en = now()
          WHERE id = $1`,
        [reunionId, fecha, horaInicio, horaFin, lugarOEnlace, estado]
      );
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "reunion.actualizada",
      entidad: "reunion",
      entidadId: reunionId,
      datos: { fecha, horaInicio, estado },
    });

    revalidatePath("/[locale]/(portal)/calendario/reuniones", "page");
    revalidatePath("/[locale]/(portal)/calendario", "page");
    programarDespachoCorreo();

    return {
      exito: true,
      reunionId,
    };
  } catch (error) {
    console.error("[reuniones] error actualizando reunión", error);
    return { error: "error_actualizar" };
  }
}

/**
 * Cancela una reunión con motivo.
 */
export async function cancelarReunionAction(
  _previo: EstadoAccionReunion,
  formData: FormData
): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();
  const reunionId = String(formData.get("reunion_id") ?? "").trim();
  const motivo = String(formData.get("motivo") ?? "").trim();
  // «Esta y las siguientes» de una serie que se repite (0212).
  const conSiguientes = formData.get("siguientes") === "1";

  if (!reunionId) return { error: "falta_id" };

  const reunion = await consultarUna<{
    id: string;
    organizador_usuario_id: string;
    descripcion: string | null;
    titulo: string;
    fecha: string;
    serie_id: string | null;
  }>(
    `SELECT id, organizador_usuario_id, descripcion, titulo,
            to_char(fecha, 'YYYY-MM-DD') AS fecha, serie_id
       FROM reunion WHERE id = $1`,
    [reunionId],
  );

  if (!reunion) return { error: "no_encontrada" };

  const puedeGestionar =
    usuarioTienePermiso(usuario, "reuniones.gestionar") ||
    reunion.organizador_usuario_id === usuario.id;

  if (!puedeGestionar) {
    return { error: "sin_permiso_cancelar" };
  }

  const descActualizada = [
    reunion.descripcion,
    motivo ? `[CANCELACIÓN]: ${motivo}` : "[CANCELADA POR ORGANIZADOR]",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    // La cancelación y el aviso van juntos: un convocado que no se entera de
    // que se canceló se presenta a una reunión que no existe.
    await enTransaccion(async (cliente) => {
      await cliente.query(
        `UPDATE reunion
            SET estado = 'cancelada',
                descripcion = $2,
                actualizado_en = now()
          WHERE id = $1`,
        [reunionId, descActualizada]
      );
      if (conSiguientes && reunion.serie_id) {
        await cliente.query(
          `UPDATE reunion
              SET estado = 'cancelada', actualizado_en = now()
            WHERE serie_id = $1 AND fecha > $2::date AND estado IN ('programada', 'reprogramada')`,
          [reunion.serie_id, reunion.fecha],
        );
      }
      await avisarConvocados(cliente, reunionId, usuario.id, { clase: "cancelada", motivo, siguientes: Boolean(conSiguientes && reunion.serie_id) });
    });

    await registrar({
      usuarioId: usuario.id,
      accion: "reunion.cancelada",
      entidad: "reunion",
      entidadId: reunionId,
      datos: { motivo },
    });

    revalidatePath("/[locale]/(portal)/calendario/reuniones", "page");
    revalidatePath("/[locale]/(portal)/calendario", "page");
    programarDespachoCorreo();
    programarDespachoPush();

    return {
      exito: true,
      reunionId,
    };
  } catch (error) {
    console.error("[reuniones] error cancelando reunión", error);
    return { error: "error_cancelar" };
  }
}

/**
 * Cambia el estado de una llamada virtual/híbrida a `en_curso` (en vivo) o
 * `realizada` (finalizada). Solo el organizador o quien tenga `reuniones.gestionar`.
 */
export async function cambiarEstadoLlamadaAction(
  reunionId: string,
  nuevoEstado: "en_curso" | "realizada",
): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();
  const gestiona = usuarioTienePermiso(usuario, "reuniones.gestionar");

  if (!reunionId) return { error: "no_encontrada" };
  if (nuevoEstado !== "en_curso" && nuevoEstado !== "realizada") {
    return { error: "error_actualizar" };
  }

  try {
    const actualizada = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<{
        id: string;
        titulo: string;
        modalidad: string;
        lugar_o_enlace: string | null;
      }>(
        `UPDATE reunion
            SET estado = $2,
                actualizado_en = now()
          WHERE id = $1
            AND estado <> 'cancelada'
            AND ($3::boolean OR organizador_usuario_id = $4)
          RETURNING id, titulo, modalidad, lugar_o_enlace`,
        [reunionId, nuevoEstado, gestiona, usuario.id],
      );

      const fila = rows[0];
      if (!fila) return null;

      // Al terminar se cierra la lista de la sala nativa y se apagan las notas (0219).
      if (nuevoEstado === "realizada") {
        await cliente.query("UPDATE reunion SET notas_desde = NULL WHERE id = $1", [reunionId]);
        await cerrarAsistencia(cliente, reunionId);
      }

      if (nuevoEstado === "en_curso") {
        await avisarConvocados(cliente, reunionId, usuario.id, { clase: "en_vivo" });
      }

      return fila;
    });

    if (!actualizada) return { error: "sin_permiso_modificar" };
    // Después de responder: si falla, el cron diario las borra igual, y con la reunión terminada ya no abren nada.
    if (nuevoEstado === "realizada") after(() => soltarInvitados(reunionId).catch((e) => console.error("[sala] invitados", e)));

    await registrar({
      usuarioId: usuario.id,
      accion: nuevoEstado === "en_curso" ? "reunion.iniciada" : "reunion.finalizada",
      entidad: "reunion",
      entidadId: reunionId,
    });

    revalidatePath("/[locale]/calendario/reuniones", "page");
    revalidatePath("/[locale]/portal/estudiante", "page");
    revalidatePath("/[locale]/portal/profesor", "page");
    programarDespachoCorreo();
    programarDespachoPush();

    return { exito: true, reunionId };
  } catch (error) {
    console.error("[reuniones] error cambiando estado de llamada", error);
    return { error: "error_actualizar" };
  }
}
