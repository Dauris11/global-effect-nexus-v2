"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { enTransaccion } from "@/lib/db";
import {
  usuarioTienePermiso,
} from "@/lib/rbac";
import {
  PLATAFORMAS_REUNION,
  RECORDATORIOS_REUNION,
  REPETICIONES_REUNION,
  fechasDeSerie,
  type ModalidadReunion,
  type PlataformaReunion,
  type RepeticionReunion,
  type TipoReunion,
} from "@/lib/reuniones";
import { enlaceSeguro, proveedorDeEnlace } from "@/lib/enlaces-llamada";
import { puedeConvocar } from "@/server/reuniones/alcance";
import { avisarConvocados } from "@/server/reuniones/avisos";
import { soltarInvitados } from "@/server/reuniones/invitados";
import { cerrarAsistencia, reunionDeSala } from "@/server/reuniones/sala";
import { prepararTareasDeMinuta } from "@/server/reuniones/tareas-minuta";
import { programarDespachoCorreo } from "@/server/compartidos/notificaciones";
import { programarDespachoPush } from "@/server/push/despacho";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  /** Mientras la persona miraba la pantalla, la reunión pasó a un estado que ya no admite lo que pidió. */
  | "ya_cambio"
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
  if (estudianteId && !ES_UUID.test(estudianteId)) return { error: "no_permitido" };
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
    const leidos: unknown = JSON.parse(participantesRaw);

    participantesIds = Array.isArray(leidos) ? leidos.filter((p) => ES_UUID.test(String(p?.id ?? ""))).slice(0, 1000) : [];
  } catch {
    participantesIds = [];
  }

  try {
    const resultado = await enTransaccion(async (cliente) => {
      let primera: { id: string; folio: number } | null = null;
      const estudiantes = [...(estudianteId ? [estudianteId] : []), ...participantesIds.filter((p) => p.tipo === "estudiante").map((p) => p.id)];

      if (!(await puedeConvocar(cliente, usuario, estudiantes))) return null;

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

    if (!resultado) return { error: "no_permitido" };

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

  const reunion = await reunionDeSala(reunionId, usuario);

  if (!reunion) return { error: "no_encontrada" };
  if (!reunion.dirige) return { error: "sin_permiso_minuta" };

  let asistenciasMap: Record<string, string> = {};
  try {
    asistenciasMap = JSON.parse(asistenciasRaw);
  } catch {
    asistenciasMap = {};
  }

  try {
    const guardada = await enTransaccion(async (cliente) => {
      // Una cancelada no tuvo acuerdos; en las demás el acta se escribe y se corrige.
      const { rowCount } = await cliente.query(
        `UPDATE reunion
            SET conclusiones_o_minuta = $2,
                estado = CASE WHEN $3 THEN 'realizada' ELSE estado END,
                actualizado_en = now()
          WHERE id = $1 AND estado <> 'cancelada'`,
        [reunionId, minuta, marcarRealizada]
      );

      if (!rowCount) return false;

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

      return true;
    });

    if (!guardada) return { error: "ya_cambio" };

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

  const reunion = await reunionDeSala(reunionId, usuario);

  if (!reunion) return { error: "no_encontrada" };
  if (!reunion.dirige) return { error: "sin_permiso_cancelar" };

  try {
    // La cancelación y el aviso van juntos: un convocado que no se entera de
    // que se canceló se presenta a una reunión que no existe.
    const hecha = await enTransaccion(async (cliente) => {
      // Se cancela lo que está por hacerse: una en curso se termina, y una hecha ya tiene acta y asistencia.
      const { rows } = await cliente.query<{ fecha: string; serie_id: string | null }>(
        `UPDATE reunion
            SET estado = 'cancelada',
                descripcion = concat_ws(E'\\n\\n', NULLIF(descripcion, ''), $2::text),
                actualizado_en = now()
          WHERE id = $1 AND estado IN ('programada', 'reprogramada')
          RETURNING to_char(fecha, 'YYYY-MM-DD') AS fecha, serie_id`,
        [reunionId, motivo ? `[CANCELACIÓN]: ${motivo}` : "[CANCELADA POR ORGANIZADOR]"]
      );
      const cancelada = rows[0];

      if (!cancelada) return false;
      if (conSiguientes && cancelada.serie_id) {
        await cliente.query(
          `UPDATE reunion
              SET estado = 'cancelada', actualizado_en = now()
            WHERE serie_id = $1 AND fecha > $2::date AND estado IN ('programada', 'reprogramada')`,
          [cancelada.serie_id, cancelada.fecha],
        );
      }
      await avisarConvocados(cliente, reunionId, usuario.id, { clase: "cancelada", motivo, siguientes: Boolean(conSiguientes && cancelada.serie_id) });

      return true;
    });

    if (!hecha) return { error: "ya_cambio" };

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
 * `realizada` (finalizada). Solo quien la dirige (ver `reunionDeSala`).
 *
 * Se inicia lo que está por hacerse. Se termina también sin haberla iniciado: a la sala del portal se puede entrar
 * antes de que alguien pulse «Iniciar».
 */
export async function cambiarEstadoLlamadaAction(
  reunionId: string,
  nuevoEstado: "en_curso" | "realizada",
): Promise<EstadoAccionReunion> {
  const usuario = await requerirUsuario();

  if (!reunionId) return { error: "no_encontrada" };
  if (nuevoEstado !== "en_curso" && nuevoEstado !== "realizada") {
    return { error: "error_actualizar" };
  }

  try {
    const reunion = await reunionDeSala(reunionId, usuario);

    if (!reunion?.dirige) return { error: "sin_permiso_modificar" };
    // Un doble clic no es un error, ni vuelve a avisar a nadie.
    if (reunion.estado === nuevoEstado) return { exito: true, reunionId };
    const actualizada = await enTransaccion(async (cliente) => {
      const { rowCount } = await cliente.query(
        `UPDATE reunion
            SET estado = $2,
                actualizado_en = now()
          WHERE id = $1 AND estado = ANY($3::text[])`,
        [reunionId, nuevoEstado, nuevoEstado === "en_curso" ? ["programada", "reprogramada"] : ["programada", "reprogramada", "en_curso"]],
      );

      if (!rowCount) return false;

      // Al terminar se cierra la lista de la sala nativa y se apagan las notas (0219).
      if (nuevoEstado === "realizada") {
        await cliente.query("UPDATE reunion SET notas_desde = NULL WHERE id = $1", [reunionId]);
        await cerrarAsistencia(cliente, reunionId);
      }

      if (nuevoEstado === "en_curso") {
        await avisarConvocados(cliente, reunionId, usuario.id, { clase: "en_vivo" });
      }

      return true;
    });

    if (!actualizada) return { error: "ya_cambio" };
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
