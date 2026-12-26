"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";

import { registrar } from "@/lib/auditoria";
import { requerirUsuario } from "@/lib/auth";
import { claveDeClase, type OrigenClase } from "@/lib/clases";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { MAXIMO_TAREAS_MINUTA } from "@/lib/minuta-tareas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { ASISTENCIAS_LISTA, DIAS_GRABACION, MAXIMO_GRABACIONES_BYTES, TIPOS_GRABACION, type AsistenciaLista, type TipoGrabacion } from "@/lib/reuniones";
import { borrarGrabacion, firmarGrabacion } from "@/lib/supabase/almacen";

import { claseDelDocente } from "@/server/profesor/clases";

import { abrirClase, asistenciaAClase } from "./clase-en-linea";
import { admitir, despedir, tokenDeEnlace } from "./invitados";
import { redactarMinuta } from "./minuta-elly";
import { reunionDeSala, salaAbierta } from "./sala";
import { resolverTareasDeMinuta, type EntradaTarea } from "./tareas-minuta";

export type ErrorSala = "sin_permiso" | "sin_ia" | "sin_notas" | "fallo_ia" | "sin_espacio" | "error";

/** Quien dirige la reunión (organizador o `reuniones.gestionar`); para los demás, `null`. */
async function quienDirige(reunionId: string) {
  const usuario = await requerirUsuario();
  const reunion = await reunionDeSala(String(reunionId), usuario);

  return reunion?.dirige ? { usuario, reunion } : null;
}

/**
 * El docente da la clase en el portal: la abre, convoca a los inscritos y les avisa en la campana. Misma puerta que
 * pasar lista (`academico.escribir` sobre cualquier clase, o `docencia.impartir` y solo las suyas) más `reuniones.clase_en_linea`.
 */
export async function iniciarClaseAction(origen: OrigenClase, claseId: string): Promise<{ reunionId?: string; error?: "sin_permiso" | "sin_periodo" | "error" }> {
  const usuario = await requerirUsuario();
  const administra = usuarioTienePermiso(usuario, "academico.escribir");

  if (!usuarioTienePermiso(usuario, "reuniones.clase_en_linea") || (!administra && !usuarioTienePermiso(usuario, "docencia.impartir"))) return { error: "sin_permiso" };
  if (origen !== "g360" && origen !== "universidad") return { error: "error" };
  const clase = await claseDelDocente(administra ? null : usuario.id, origen, String(claseId));

  if (!clase) return { error: "sin_permiso" };
  if (!clase.periodo_id) return { error: "sin_periodo" };
  const periodoId = clase.periodo_id;

  try {
    const abierta = await enTransaccion(async (cliente) => {
      const r = await abrirClase(cliente, { origen, id: clase.id, periodoId, nombre: clase.nombre, docenteId: usuario.id });

      // Solo la primera vez del día: reabrir tras un corte no vuelve a sonarles a todos.
      if (r.nueva) {
        await cliente.query(
          `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace)
           SELECT u.id, $2, $3, 'reunion', $4 FROM reunion_participante rp
             JOIN estudiante e ON e.id = rp.estudiante_id JOIN usuario u ON u.id = e.usuario_id AND u.activo
            WHERE rp.reunion_id = $1`,
          [r.id, `Clase en vivo: ${clase.nombre}`, "Tu docente abrió la clase en línea. Entra desde el portal.", `/portal/estudiante/clases/${claveDeClase(origen, clase.id)}`],
        );
      }

      return r;
    });

    await registrar({ usuarioId: usuario.id, accion: "clase.en_linea_iniciada", entidad: "reunion", entidadId: abierta.id, datos: { origen, clase: clase.id } });

    return { reunionId: abierta.id };
  } catch (error) {
    console.error("[clase] no se pudo abrir en línea", error);

    return { error: "error" };
  }
}

/** El enlace para compartir (la parte secreta; la dirección la pone el navegador). */
export async function enlaceDeReunionAction(reunionId: string): Promise<{ token?: string; error?: ErrorSala }> {
  const usuario = await requerirUsuario();
  const reunion = await reunionDeSala(String(reunionId), usuario);

  if (!reunion?.admite) return { error: "sin_permiso" };
  const token = await tokenDeEnlace(reunion.id);

  if (!token) return { error: "error" };
  await registrar({ usuarioId: usuario.id, accion: "reunion.enlace_compartido", entidad: "reunion", entidadId: reunion.id });

  return { token };
}

/** Admitir o no a quien espera, o sacar a un invitado que ya entró. */
export async function atenderInvitadoAction(reunionId: string, invitadoId: string, admite: boolean): Promise<{ error?: ErrorSala }> {
  const usuario = await requerirUsuario();
  const reunion = await reunionDeSala(String(reunionId), usuario);

  if (!reunion?.admite || !salaAbierta(reunion) || reunion.estado === "realizada") return { error: "sin_permiso" };
  const hecho = await (admite === true ? admitir : despedir)(reunion.id, String(invitadoId), usuario.id);

  if (!hecho) return { error: "error" };
  await registrar({ usuarioId: usuario.id, accion: admite === true ? "reunion.invitado_admitido" : "reunion.invitado_rechazado", entidad: "reunion", entidadId: reunion.id, datos: { invitado: String(invitadoId) } });

  return {};
}

/** Enciende o apaga las notas de Elly. Con ellas apagadas el servidor no acepta ninguna frase. */
export async function alternarNotasAction(reunionId: string, activas: boolean): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d?.reunion.notas) return { error: "sin_permiso" };
  await consultar("UPDATE reunion SET notas_desde = CASE WHEN $2::boolean THEN coalesce(notas_desde, now()) END WHERE id = $1", [d.reunion.id, activas === true]);
  await registrar({ usuarioId: d.usuario.id, accion: activas ? "reunion.notas_activadas" : "reunion.notas_apagadas", entidad: "reunion", entidadId: d.reunion.id });

  return {};
}

export async function redactarMinutaAction(reunionId: string): Promise<{ texto?: string; error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d?.reunion.notas) return { error: "sin_permiso" };

  return redactarMinuta(d.reunion, d.usuario, (await getLocale()) === "en" ? "en" : "es");
}

/** Crea las tareas de la minuta o, si quien dirige no puede, se las pide a coordinación. */
export async function enviarTareasMinutaAction(reunionId: string, entradas: EntradaTarea[]): Promise<{ n?: number; error?: ErrorSala | "sin_coordinacion" }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  const limpias = (Array.isArray(entradas) ? entradas : []).slice(0, MAXIMO_TAREAS_MINUTA).map((e) => ({ clave: String(e?.clave ?? ""), personaId: String(e?.personaId ?? ""), fecha: e?.fecha ? String(e.fecha) : null }));
  const n = await resolverTareasDeMinuta(d.usuario, d.reunion.id, limpias);

  if (n === null) return { error: "sin_coordinacion" };
  revalidatePath("/[locale]/(portal)", "layout");

  return { n };
}

/** Pasar lista a mano. Queda marcado como manual: la sala ya no lo cambia sola. */
export async function marcarAsistenciaAction(reunionId: string, participanteId: string, asistencia: AsistenciaLista): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  if (!ASISTENCIAS_LISTA.includes(asistencia)) return { error: "error" };
  const fila = await consultarUna<{ id: string }>(
    "UPDATE reunion_participante SET asistencia = $3, asistencia_manual = true WHERE id::text = $1 AND reunion_id = $2 RETURNING id",
    [String(participanteId), d.reunion.id, asistencia],
  );

  if (!fila) return { error: "error" };
  // Corregir después de terminada la clase también corrige la asistencia de la clase.
  if (d.reunion.tipo === "clase" && d.reunion.estado === "realizada") await enTransaccion((c) => asistenciaAClase(c, d.reunion.id));
  await registrar({ usuarioId: d.usuario.id, accion: "reunion.asistencia_corregida", entidad: "reunion", entidadId: d.reunion.id, datos: { participante: fila.id, asistencia } });

  return {};
}

export async function iniciarGrabacionAction(reunionId: string, tipo: TipoGrabacion, mime: string): Promise<{ id?: string; error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d?.reunion.graba) return { error: "sin_permiso" };
  const limpio = String(mime).split(";")[0];

  if (!TIPOS_GRABACION.includes(tipo) || ![`${tipo}/webm`, `${tipo}/mp4`].includes(limpio)) return { error: "error" };
  const uso = await consultarUna<{ bytes: number }>("SELECT coalesce(sum(bytes), 0)::float8 AS bytes FROM reunion_grabacion WHERE borrada_en IS NULL");

  // Las grabaciones comparten el espacio con los documentos del portal: antes de llenarlo, se deja de grabar.
  const gb = Number(process.env.GRABACIONES_MAX_GB);

  if ((uso?.bytes ?? 0) >= (gb > 0 ? gb * 1e9 : MAXIMO_GRABACIONES_BYTES)) return { error: "sin_espacio" };
  const fila = await consultarUna<{ id: string }>("INSERT INTO reunion_grabacion (reunion_id, grabo_id, tipo, mime) VALUES ($1, $2, $3, $4) RETURNING id", [d.reunion.id, d.usuario.id, tipo, limpio]);

  if (!fila) return { error: "error" };
  await registrar({ usuarioId: d.usuario.id, accion: "reunion.grabacion_iniciada", entidad: "reunion", entidadId: d.reunion.id, datos: { grabacion: fila.id, tipo } });

  return { id: fila.id };
}

export async function terminarGrabacionAction(reunionId: string, grabacionId: string): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d) return { error: "sin_permiso" };
  await consultar("UPDATE reunion_grabacion SET terminada_en = now() WHERE id::text = $1 AND reunion_id = $2 AND terminada_en IS NULL", [String(grabacionId), d.reunion.id]);

  return {};
}

/** Enlaces de las partes, para quien estuvo convocado o gestiona. Cada vez que alguien la abre queda en la bitácora. */
export async function abrirGrabacionAction(reunionId: string, grabacionId: string): Promise<{ urls?: string[]; error?: ErrorSala }> {
  const usuario = await requerirUsuario();
  const reunion = await reunionDeSala(String(reunionId), usuario);

  if (!reunion) return { error: "sin_permiso" };
  const g = await consultarUna<{ id: string; partes: number }>("SELECT id, partes FROM reunion_grabacion WHERE id::text = $1 AND reunion_id = $2 AND borrada_en IS NULL AND partes > 0 AND iniciada_en > now() - make_interval(days => $3)", [String(grabacionId), reunion.id, DIAS_GRABACION]);

  if (!g) return { error: "error" };
  const urls = await firmarGrabacion(Array.from({ length: g.partes }, (_, n) => `${reunion.id}/${g.id}/${n}`));

  if (!urls) return { error: "error" };
  await registrar({ usuarioId: usuario.id, accion: "reunion.grabacion_vista", entidad: "reunion", entidadId: reunion.id, datos: { grabacion: g.id } });

  return { urls };
}

export async function borrarGrabacionAction(reunionId: string, grabacionId: string): Promise<{ error?: ErrorSala }> {
  const d = await quienDirige(reunionId);

  if (!d?.reunion.graba) return { error: "sin_permiso" };
  const g = await consultarUna<{ id: string; partes: number }>("SELECT id, partes FROM reunion_grabacion WHERE id::text = $1 AND reunion_id = $2 AND borrada_en IS NULL", [String(grabacionId), d.reunion.id]);

  // Primero los archivos: si fallan, la fila sigue y se puede reintentar; al revés quedarían voces guardadas sin dueño.
  if (!g || !(await borrarGrabacion(Array.from({ length: g.partes + 1 }, (_, n) => `${d.reunion.id}/${g.id}/${n}`)))) return { error: "error" };
  await consultar("UPDATE reunion_grabacion SET borrada_en = now(), terminada_en = coalesce(terminada_en, now()) WHERE id = $1", [g.id]);
  await registrar({ usuarioId: d.usuario.id, accion: "reunion.grabacion_borrada", entidad: "reunion", entidadId: d.reunion.id, datos: { grabacion: g.id } });

  return {};
}
