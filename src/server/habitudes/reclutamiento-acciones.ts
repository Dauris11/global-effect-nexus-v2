"use server";

import { revalidatePath } from "next/cache";

import type { PoolClient } from "pg";

import { registrar } from "@/lib/auditoria";
import { requerirPermiso } from "@/lib/auth";
import { consultar, enTransaccion } from "@/lib/db";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { notificarUsuario } from "@/server/compartidos/notificaciones";
import { precalificacionAprobada } from "@/server/habitudes/precalificacion";
import { cargarCandidatos, esUuid, guardarReclutadoEnBase, type EstadoReclutamiento } from "@/server/habitudes/reclutamiento-nucleo";
import { guardarTranscripcion, procesarEntrevista, type EstadoEntrevista } from "@/server/ia/entrevista-nucleo";
import { responderPreguntas, type ResultadoGuia } from "@/server/ia/guia-entrevista";
import { ESTADOS_CON_NIVEL, ESTADOS_EDITABLES, NIVELES_ENTREVISTA, type NivelEntrevista } from "@/lib/reclutamiento";
import type { TramoRespuesta } from "@/lib/guia-entrevista";
import { anunciarSalida, aplicarSalida, type Salida } from "@/server/expedientes/salida";

export type { EstadoReclutamiento };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RUTA = "/habitudes/visitas/reclutamiento";

function revalidarReclutamiento(id?: string) {
  revalidatePath(`/[locale]${RUTA}`, "page");
  revalidatePath("/[locale]/habitudes/visitas/precalificacion", "page");
  if (id) revalidatePath(`/[locale]${RUTA}/${id}`, "page");
  revalidatePath("/[locale]/habitudes/liceos", "page");
  revalidatePath("/[locale]/estudiantes/expedientes", "page");
  if (id) revalidatePath(`/[locale]/estudiantes/expedientes/${id}`, "page");
}

/**
 * El profesor de Habitudes registra o completa, desde el formulario guiado, la ficha que
 * recolectó en su visita: es el futuro expediente. Queda en `reclutado` para el primer filtro,
 * que es de Administración (dic 2026: el Director de Habitudes supervisa, no decide quién entra). La validación y la escritura viven en `reclutamiento-nucleo.ts`;
 * aquí van la sesión, el aviso al director, la auditoría y la caché.
 */
export async function guardarReclutadoHabitudesAction(
  _prev: EstadoReclutamiento,
  datos: FormData,
): Promise<EstadoReclutamiento> {
  const usuario = await requerirPermiso("expedientes.postular");
  const ctx = { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") };
  let r: Awaited<ReturnType<typeof guardarReclutadoEnBase>>;

  try {
    r = await guardarReclutadoEnBase(ctx, datos);
  } catch (err) {
    console.error("[habitudes] Error al guardar candidato reclutado:", err);
    return { estado: "error" };
  }
  if (r.estado !== "ok" || !r.id) return { estado: r.estado, faltan: r.faltan };

  // La entrevista con Elly hecha antes de que existiera la ficha: su transcripción va al historial ahora.
  const entrevista = datos.get("entrevista");

  if (r.esNuevo && typeof entrevista === "string" && entrevista.trim() && usuarioTienePermiso(usuario, "ia.usar")) {
    await guardarTranscripcion(r.id, entrevista, null, usuario.id).catch((err) => console.error("[habitudes] no se guardó la entrevista:", err));
  }

  // Ya no se avisa a Administración al guardar (0206): la ficha nace «entrevistada» y le llega cuando el
  // reclutador aprueba la entrevista (`decidirEntrevistaAction`).
  try {
    await registrar({
      usuarioId: usuario.id,
      accion: r.esNuevo ? "habitudes.candidato_reclutado" : "habitudes.candidato_actualizado",
      entidad: "estudiante",
      entidadId: r.id,
      datos: { nombre: r.nombre, precalificacionId: r.esNuevo ? String(datos.get("precalificacion_id") ?? "") : null },
    });
  } catch (err) {
    // La ficha ya quedó guardada: un aviso que falla no debe hacer creer que se perdió.
    console.error("[habitudes] Aviso o auditoría del reclutado falló:", err);
  }

  // Con una ficha nueva no se revalida: Next repintaría `/nuevo`, cuya precalificación acaba de borrarse, y mandaría a
  // la lista antes de que el asistente limpie el borrador y abra la ficha. El asistente refresca después de navegar.
  if (!r.esNuevo) revalidarReclutamiento(r.id);

  return { estado: "ok", id: r.id };
}

/**
 * Primer filtro, de Administración (`expedientes.escribir`; el Director de Habitudes no lo tiene,
 * aunque sí `habitudes.supervisar`, y por eso esa ya no es la puerta):
 * - `aprobar`: pasa de `reclutado` a `postulado`, listo para la validación hacia la Academia.
 * - `rechazar`: pasa de `reclutado` a `retirado` con motivo obligatorio y notifica
 *   al profesor reclutador.
 */
export async function filtrarCandidatoHabitudesAction(
  _prev: EstadoReclutamiento,
  datos: FormData,
): Promise<EstadoReclutamiento> {
  const usuario = await requerirPermiso("expedientes.escribir");
  const id = String(datos.get("estudiante_id") ?? "").trim();
  const decision = String(datos.get("decision") ?? "").trim();
  const motivo = String(datos.get("motivo") ?? "").trim().slice(0, 500);

  if (!UUID.test(id) || (decision !== "aprobar" && decision !== "rechazar")) {
    return { estado: "invalido" };
  }
  if (decision === "rechazar" && !motivo) return { estado: "motivo_requerido" };

  const nuevoEstado = decision === "aprobar" ? "postulado" : "retirado";
  let salida: Salida | null = null;

  try {
    const meta = await enTransaccion(async (c) => {
      const fila = await c.query<{ nombre: string; estado: string; reclutado_por: string | null }>(
        `SELECT nombre, estado::text AS estado, reclutado_por::text AS reclutado_por
           FROM public.estudiante WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const actual = fila.rows[0];

      if (!actual) return "no_encontrado" as const;
      if (actual.estado !== "reclutado") return "invalido" as const;

      await c.query(
        `UPDATE public.estudiante
            SET estado = $2::estado_estudiante,
                filtro_habitudes_por = $3,
                filtro_habitudes_en = now()
          WHERE id = $1`,
        [id, nuevoEstado, usuario.id],
      );

      await c.query(
        `INSERT INTO public.estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
         VALUES ($1, 'reclutado'::estado_estudiante, $2::estado_estudiante, $3, $4, $5::date)`,
        [id, nuevoEstado, usuario.id, motivo || "Aprobado en primer filtro de Administración", claveDia()],
      );

      salida = await aplicarSalida(c, id, actual.estado, nuevoEstado, claveDia());

      return actual;
    });

    if (meta === "no_encontrado" || meta === "invalido") return { estado: meta };
    await anunciarSalida(salida, usuario.id, id, nuevoEstado);

    // Quien decide ya es Administración: el aviso va al profesor que lo reclutó, en los dos sentidos.
    if (decision === "aprobar" && meta.reclutado_por) {
      await notificarUsuario({
        usuarioId: meta.reclutado_por,
        titulo: `Candidato aprobado en primer filtro: ${meta.nombre}`,
        mensaje: `${usuario.nombre} lo pasó a entrevista.`,
        tipo: "solicitud",
        enlace: `${RUTA}/${id}`,
      });
    } else if (decision === "rechazar" && meta.reclutado_por) {
      await notificarUsuario({
        usuarioId: meta.reclutado_por,
        titulo: `Candidato devuelto en primer filtro: ${meta.nombre}`,
        mensaje: motivo,
        tipo: "alerta",
        enlace: `${RUTA}/${id}`,
      });
    }

    await registrar({
      usuarioId: usuario.id,
      accion: decision === "aprobar" ? "habitudes.filtro_aprobado" : "habitudes.filtro_rechazado",
      entidad: "estudiante",
      entidadId: id,
      datos: { nombre: meta.nombre, motivo: motivo || null },
    });
  } catch (err) {
    console.error("[habitudes] Error al filtrar candidato:", err);
    return { estado: "error" };
  }

  revalidarReclutamiento(id);

  return { estado: "ok", id };
}

/**
 * Entrevista con Elly desde el reclutamiento (dic 2026): el profesor de Habitudes entrevista al joven en su casa o
 * en el liceo y Elly propone los datos de la ficha. Puerta propia, no la del expediente: `expedientes.postular`
 * más `ia.usar`, y la MISMA regla que editar la ficha (solo las suyas y hasta que entra a la Academia). Sin `id` (ficha nueva) hace falta la precalificación aprobada (0246) y solo se extrae: la transcripción se guarda al guardar la ficha.
 */
export async function entrevistaReclutadoAction(id: string | null, transcripcion: string, precalificacionId: string | null = null): Promise<EstadoEntrevista> {
  const puerta = await puertaEntrevista(id, precalificacionId);

  if (puerta.estado !== "ok") return { estado: puerta.estado };
  if (typeof transcripcion !== "string") return { estado: "invalida" };

  return procesarEntrevista(id, transcripcion, puerta.usuarioId);
}

/**
 * La puerta de la entrevista con Elly, compartida por el cierre y las respuestas en vivo: `expedientes.postular` más
 * `ia.usar`, y con ficha, la MISMA regla que editarla (solo las suyas y hasta que entra a la Academia). La entrevista es solo del reclutador (reunión del 20 dic 2026): Administración ya no la tiene.
 */
async function puertaEntrevista(id: string | null, precalificacionId: string | null): Promise<{ estado: "ok"; usuarioId: string } | { estado: "no_permitido" | "invalida" }> {
  const usuario = await requerirPermiso("expedientes.postular");

  if (!usuarioTienePermiso(usuario, "ia.usar")) return { estado: "no_permitido" };
  if (id !== null && (typeof id !== "string" || !esUuid(id))) return { estado: "invalida" };

  const ctx = { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") };

  if (!id && !(typeof precalificacionId === "string" && (await precalificacionAprobada(ctx, precalificacionId)))) return { estado: "no_permitido" };
  if (id) {
    const [c] = await cargarCandidatos(ctx, id);

    if (!c) return { estado: "invalida" };
    if (!ESTADOS_EDITABLES.includes(c.estado)) return { estado: "no_permitido" };
  }

  return { estado: "ok", usuarioId: usuario.id };
}

/**
 * Respuestas en vivo de la guía de preguntas: con el tramo reciente de lo transcrito, Elly propone la respuesta de las
 * preguntas que el reclutador ya hizo. No guarda nada: lo guardado es la entrevista al cerrarla, ya corroborada.
 */
export async function responderGuiaAction(id: string | null, tramos: TramoRespuesta[], precalificacionId: string | null = null): Promise<ResultadoGuia | { estado: "no_permitido" | "invalida" }> {
  const puerta = await puertaEntrevista(id, precalificacionId);

  if (puerta.estado !== "ok") return { estado: puerta.estado };
  if (!Array.isArray(tramos) || !tramos.every((t) => t && typeof t.id === "string" && typeof t.texto === "string")) {
    return { estado: "invalida" };
  }

  return responderPreguntas(tramos.map((t) => ({ id: t.id, texto: t.texto })), puerta.usuarioId);
}

type NivelElegido = { nivel: NivelEntrevista; motivo: string };

function nivelValido(n: { nivel: string; motivo: string } | null): NivelElegido | null {
  const nivel = NIVELES_ENTREVISTA.find((x) => x === n?.nivel);
  const motivo = String(n?.motivo ?? "").trim().slice(0, 1000);

  return nivel && motivo ? { nivel, motivo } : null;
}

const escribirNivel = (c: PoolClient, estudianteId: string, n: NivelElegido, usuarioId: string) =>
  c.query(
    `INSERT INTO public.perfil_socioeconomico (estudiante_id, nivel, nivel_motivo, nivel_por, nivel_en) VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (estudiante_id) DO UPDATE SET nivel = EXCLUDED.nivel, nivel_motivo = EXCLUDED.nivel_motivo, nivel_por = EXCLUDED.nivel_por, nivel_en = now()`,
    [estudianteId, n.nivel, n.motivo, usuarioId],
  );

/** Corregir el nivel después de la entrevista, o ponérselo a quien pasó antes de que existiera. */
export async function cambiarNivelAction(id: string, nivel: string, motivo: string): Promise<EstadoDecisionEntrevista> {
  const usuario = await requerirPermiso("expedientes.postular");
  const elegido = nivelValido({ nivel, motivo });

  if (!elegido) return { estado: "nivel_requerido" };
  const ctx = { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") };
  const [candidato] = await cargarCandidatos(ctx, id);

  if (!candidato) return { estado: "no_encontrado" };
  if (!ESTADOS_CON_NIVEL.includes(candidato.estado)) return { estado: "invalido" };

  try {
    await enTransaccion((c) => escribirNivel(c, id, elegido, usuario.id));
    // Qué nivel tiene se ve en su ficha, no en la bitácora, que la lee más gente.
    await registrar({ usuarioId: usuario.id, accion: "habitudes.nivel_cambiado", entidad: "estudiante", entidadId: id, datos: {} });
  } catch (err) {
    console.error("[habitudes] Error al cambiar el nivel:", err);

    return { estado: "error" };
  }
  revalidarReclutamiento(id);

  return { estado: "ok" };
}

export type EstadoDecisionEntrevista = {
  estado: "inicial" | "ok" | "no_permitido" | "no_encontrado" | "invalido" | "motivo_invalido" | "nota_requerida" | "nivel_requerido" | "error";
};

const MOTIVOS_DESCALIFICACION = { indice_academico: "Índice académico", condicion_vida: "Condición de vida" } as const;

/**
 * Resultado de la entrevista (reunión del 20 dic 2026). Lo decide el MISMO reclutador que entrevistó (o el director,
 * que ve todas las fichas): es quien estuvo con el joven. Sin cambiar estados a mano:
 * - `aprobar`: `entrevistado` → `reclutado`, y le llega a Administración para el primer filtro.
 *   Lleva el nivel con su porqué: lo elige esa persona, y no va ni al camino ni al aviso.
 * - `descalificar`: `entrevistado` → `no_calificado`, con motivo cerrado (índice académico o condición de vida) y una
 *   nota obligatoria, porque al joven se le entrega un informe con la razón.
 */
export async function decidirEntrevistaAction(
  id: string,
  decision: "aprobar" | "descalificar",
  motivo: string | null = null,
  nota = "",
  nivel: { nivel: string; motivo: string } | null = null,
): Promise<EstadoDecisionEntrevista> {
  const usuario = await requerirPermiso("expedientes.postular");

  if (!UUID.test(id) || (decision !== "aprobar" && decision !== "descalificar")) return { estado: "invalido" };

  const texto = String(nota ?? "").trim().slice(0, 2000);
  const clave = decision === "descalificar" ? motivo : null;

  if (decision === "descalificar") {
    if (clave !== "indice_academico" && clave !== "condicion_vida") return { estado: "motivo_invalido" };
    if (!texto) return { estado: "nota_requerida" };
  }

  const elegido = decision === "aprobar" ? nivelValido(nivel) : null;

  if (decision === "aprobar" && !elegido) return { estado: "nivel_requerido" };

  // La misma visibilidad que la lista: el profesor solo decide sobre las fichas que él reclutó.
  const ctx = { usuarioId: usuario.id, nombre: usuario.nombre, esDirector: usuarioTienePermiso(usuario, "habitudes.supervisar") };
  const [candidato] = await cargarCandidatos(ctx, id);

  if (!candidato) return { estado: "no_encontrado" };

  const nuevoEstado = decision === "aprobar" ? "reclutado" : "no_calificado";
  const motivoEtapa =
    decision === "aprobar" ? "Aprobado en la entrevista" : `${MOTIVOS_DESCALIFICACION[clave as keyof typeof MOTIVOS_DESCALIFICACION]}: ${texto}`;

  try {
    const r = await enTransaccion(async (c) => {
      const fila = await c.query<{ estado: string }>(`SELECT estado::text AS estado FROM public.estudiante WHERE id = $1 FOR UPDATE`, [id]);

      if (!fila.rows[0]) return "no_encontrado" as const;
      // Solo desde «entrevistado»: dos clics seguidos o una pestaña vieja no vuelven a mover a nadie.
      if (fila.rows[0].estado !== "entrevistado") return "invalido" as const;

      await c.query(
        `UPDATE public.estudiante
            SET estado = $2::estado_estudiante,
                entrevista_decidida_por = $3,
                entrevista_decidida_en = now(),
                descalificacion_motivo = $4,
                descalificacion_nota = $5
          WHERE id = $1`,
        [id, nuevoEstado, usuario.id, clave, decision === "descalificar" ? texto : null],
      );
      await c.query(
        `INSERT INTO public.estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
         VALUES ($1, 'entrevistado'::estado_estudiante, $2::estado_estudiante, $3, $4, $5::date)`,
        [id, nuevoEstado, usuario.id, motivoEtapa, claveDia()],
      );

      if (elegido) await escribirNivel(c, id, elegido, usuario.id);

      return "ok" as const;
    });

    if (r !== "ok") return { estado: r };
  } catch (err) {
    console.error("[habitudes] Error al decidir la entrevista:", err);
    return { estado: "error" };
  }

  try {
    if (decision === "aprobar") {
      const admins = await consultar<{ id: string }>(
        `SELECT u.id
           FROM public.usuario u
           JOIN public.rol r ON r.id = u.rol_id
          WHERE u.activo AND r.nombre = 'admin' AND u.id <> $1`,
        [usuario.id],
      );

      // Va al expediente y no a la ficha de Habitudes: Administración no tiene `expedientes.postular`.
      for (const a of admins) {
        await notificarUsuario({
          usuarioId: a.id,
          titulo: `Nuevo reclutado para primer filtro: ${candidato.nombre}`,
          mensaje: `${usuario.nombre} aprobó su entrevista.`,
          tipo: "solicitud",
          enlace: `/estudiantes/expedientes/${id}`,
        });
      }
    }

    await registrar({
      usuarioId: usuario.id,
      accion: decision === "aprobar" ? "habitudes.entrevista_aprobada" : "habitudes.entrevista_descalificada",
      entidad: "estudiante",
      entidadId: id,
      datos: { nombre: candidato.nombre, motivo: clave, nota: texto || null },
    });
  } catch (err) {
    // El estado ya cambió: un aviso que falla no lo deshace.
    console.error("[habitudes] Aviso o auditoría de la entrevista falló:", err);
  }

  revalidarReclutamiento(id);

  return { estado: "ok" };
}
