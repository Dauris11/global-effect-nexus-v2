import type { PoolClient } from "pg";

import {
  calificar,
  escalarNota,
  esManual,
  intentoQueCuenta,
  type CuentaIntento,
  type Pregunta,
  type Respuesta,
} from "@/lib/examenes";
import { usuarioTienePermiso } from "@/lib/rbac";
import type { UsuarioSesion } from "@/lib/auth";

/**
 * El corazón de los exámenes, sin acciones expuestas: lo usan `acciones.ts` y `consultas.ts` dentro de sus
 * transacciones. Aquí se califica, se cierra un intento y se copia la nota a `entrega_estudiante`, que es lo
 * que leen notas, «por calificar» y reportes.
 */

type Cliente = Pick<PoolClient, "query">;

/** Margen para la red: un «Entregar» que sale a las 10:00:00 y llega a las 10:00:05 vale. */
export const GRACIA_SEGUNDOS = 30;

/**
 * El examen es de este docente: `a` = asignacion, `$2` = id del docente o null con `academico.escribir`.
 * Va dentro del WHERE, no en un `if` previo: con el id de un examen ajeno no hay fila.
 */
export const EXAMEN_DEL_DOCENTE = `(
  $2::uuid IS NULL
  OR EXISTS (SELECT 1 FROM public.materia_360 m3 WHERE m3.id = a.materia_360_id AND m3.docente_id = $2)
  OR EXISTS (SELECT 1 FROM public.materia m WHERE m.id = a.materia_id AND m.profesor_usuario_id = $2)
)`;

/** `null` = puede con todos (academico.escribir); el id = solo los suyos; `false` = ninguno. */
export function docenteDe(usuario: UsuarioSesion): string | null | false {
  if (usuarioTienePermiso(usuario, "academico.escribir")) return null;
  if (usuarioTienePermiso(usuario, "docencia.impartir")) return usuario.id;
  return false;
}

type FilaPregunta = {
  id: string;
  tipo: Pregunta["tipo"];
  enunciado: string;
  puntos: number;
  datos: Pregunta["datos"];
  clave: Pregunta["clave"];
  explicacion: string | null;
};

export const COLUMNAS_PREGUNTA = `q.id, q.tipo, q.enunciado, q.puntos::float8 AS puntos, q.datos, q.clave, q.explicacion`;

export async function preguntasDeExamen(cliente: Cliente, asignacionId: string): Promise<Pregunta[]> {
  const { rows } = await cliente.query<FilaPregunta>(
    `SELECT ${COLUMNAS_PREGUNTA} FROM public.examen_pregunta q WHERE q.asignacion_id = $1 ORDER BY q.orden, q.created_at`,
    [asignacionId],
  );
  return rows;
}

type FilaRespuesta = {
  pregunta_id: string;
  respuesta: Respuesta | null;
  archivo_url: string | null;
  revisada_por_id: string | null;
};

const sinContenido = (r: FilaRespuesta | undefined) => !r || (r.respuesta === null && r.archivo_url === null);

/**
 * Califica lo automático de un intento y deja en null lo que toca al docente. Una pregunta a mano que el
 * estudiante dejó en blanco vale 0 sin esperar a nadie: no hay nada que revisar. `soloSinRevisar` es para
 * recalificar después de corregir una clave sin pisar lo que el docente ya puso a mano.
 */
async function calificarRespuestas(cliente: Cliente, intentoId: string, preguntas: Pregunta[], soloSinRevisar: boolean) {
  const { rows } = await cliente.query<FilaRespuesta>(
    `SELECT pregunta_id, respuesta, archivo_url, revisada_por_id FROM public.examen_respuesta WHERE intento_id = $1`,
    [intentoId],
  );
  const porPregunta = new Map(rows.map((r) => [r.pregunta_id, r]));

  for (const p of preguntas) {
    const r = porPregunta.get(p.id);
    if (soloSinRevisar && r?.revisada_por_id) continue;
    const resultado =
      esManual(p) && sinContenido(r) ? { puntos: 0, correcta: false } : calificar(p, r?.respuesta ?? null);

    await cliente.query(
      `INSERT INTO public.examen_respuesta (intento_id, pregunta_id, puntos, correcta)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (intento_id, pregunta_id)
       DO UPDATE SET puntos = EXCLUDED.puntos, correcta = EXCLUDED.correcta, updated_at = now()`,
      [intentoId, p.id, resultado.puntos, resultado.correcta],
    );
  }
}

/** Suma lo calificado y decide si el intento está completo o espera al docente. */
async function recalcularIntento(cliente: Cliente, intentoId: string, asignacionId: string) {
  await cliente.query(
    `UPDATE public.examen_intento i
        SET puntos = s.puntos,
            puntos_posibles = s.posibles,
            pendientes = s.pendientes,
            estado = CASE WHEN s.pendientes > 0 THEN 'entregado' ELSE 'calificado' END
       FROM (
         SELECT coalesce(sum(r.puntos), 0) AS puntos,
                (SELECT coalesce(sum(q.puntos), 0) FROM public.examen_pregunta q WHERE q.asignacion_id = $2) AS posibles,
                (SELECT count(*) FROM public.examen_pregunta q
                   LEFT JOIN public.examen_respuesta r2 ON r2.pregunta_id = q.id AND r2.intento_id = $1
                  WHERE q.asignacion_id = $2 AND r2.puntos IS NULL)::int AS pendientes
           FROM public.examen_respuesta r
          WHERE r.intento_id = $1
       ) s
      WHERE i.id = $1 AND i.estado <> 'en_curso'`,
    [intentoId, asignacionId],
  );
}

/**
 * Copia la nota que cuenta a `entrega_estudiante`. Mientras un intento entregado espere revisión a mano, la
 * calificación queda en null y el estado en «entregado»: una nota parcial no entra al promedio que decide la
 * beca, y así el examen aparece en «por calificar» como cualquier entrega.
 */
export async function recalcularEntrega(cliente: Cliente, asignacionId: string, estudianteId: string) {
  const { rows } = await cliente.query<{
    numero: number;
    puntos: number | null;
    posibles: number | null;
    pendientes: number;
    entregado_en: string | null;
    cuenta: CuentaIntento | null;
    maximo: number;
  }>(
    `SELECT i.numero, i.puntos::float8 AS puntos, i.puntos_posibles::float8 AS posibles, i.pendientes,
            i.entregado_en::text, c.cuenta_intento AS cuenta, a.puntaje_maximo::float8 AS maximo
       FROM public.examen_intento i
       JOIN public.asignacion a ON a.id = i.asignacion_id
       LEFT JOIN public.examen_config c ON c.asignacion_id = a.id
      WHERE i.asignacion_id = $1 AND i.estudiante_id = $2 AND i.estado <> 'en_curso'`,
    [asignacionId, estudianteId],
  );
  if (rows.length === 0) return;

  const esperaRevision = rows.some((r) => r.pendientes > 0);
  const cuenta = intentoQueCuenta(
    rows.map((r) => ({ numero: r.numero, puntos: r.puntos, puntosPosibles: r.posibles, entregado: true })),
    rows[0].cuenta ?? "mejor",
  );
  const calificacion =
    esperaRevision || !cuenta ? null : escalarNota(cuenta.puntos ?? 0, cuenta.puntosPosibles ?? 0, rows[0].maximo);
  const ultima = rows.map((r) => r.entregado_en).filter(Boolean).sort().at(-1) ?? null;

  await cliente.query(
    `INSERT INTO public.entrega_estudiante (asignacion_id, estudiante_id, estado, fecha_entrega, calificacion, revisada_en)
     VALUES ($1, $2, $3::estado_entrega, coalesce($4::timestamptz, now()), $5, CASE WHEN $5::numeric IS NULL THEN NULL ELSE now() END)
     ON CONFLICT (asignacion_id, estudiante_id)
     DO UPDATE SET estado = EXCLUDED.estado,
                   fecha_entrega = EXCLUDED.fecha_entrega,
                   calificacion = EXCLUDED.calificacion,
                   revisada_en = EXCLUDED.revisada_en,
                   updated_at = now()`,
    [asignacionId, estudianteId, calificacion === null ? "entregado" : "calificado", ultima, calificacion],
  );
}

/** Cierra un intento abierto: califica, suma y pasa la nota. No hace nada si ya estaba cerrado. */
export async function cerrarIntento(cliente: Cliente, intentoId: string): Promise<boolean> {
  const { rows } = await cliente.query<{ asignacion_id: string; estudiante_id: string }>(
    `UPDATE public.examen_intento
        SET estado = 'entregado',
            -- Si se cierra por tiempo, cuenta la hora en que venció, no la de quien abrió la página después.
            entregado_en = least(now(), coalesce(vence_en, now()))
      WHERE id = $1 AND estado = 'en_curso'
      RETURNING asignacion_id, estudiante_id`,
    [intentoId],
  );
  const intento = rows[0];
  if (!intento) return false;

  const preguntas = await preguntasDeExamen(cliente, intento.asignacion_id);
  await calificarRespuestas(cliente, intentoId, preguntas, false);
  await recalcularIntento(cliente, intentoId, intento.asignacion_id);
  await recalcularEntrega(cliente, intento.asignacion_id, intento.estudiante_id);
  return true;
}

/**
 * Cierra los intentos que se quedaron abiertos pasado su tiempo (pestaña cerrada, sin conexión). No hay
 * tarea programada: se hace al leer o escribir, que es cuando importa.
 */
export async function cerrarVencidos(cliente: Cliente, filtro: { estudianteId?: string; asignacionId?: string }) {
  const { rows } = await cliente.query<{ id: string }>(
    `SELECT id FROM public.examen_intento
      WHERE estado = 'en_curso'
        AND vence_en IS NOT NULL
        AND vence_en + make_interval(secs => $3) < now()
        AND ($1::uuid IS NULL OR estudiante_id = $1)
        AND ($2::uuid IS NULL OR asignacion_id = $2)`,
    [filtro.estudianteId ?? null, filtro.asignacionId ?? null, GRACIA_SEGUNDOS],
  );
  for (const { id } of rows) await cerrarIntento(cliente, id);
}

/**
 * Tras cambiar el cierre o la duración: el plazo de quien ya está dentro se rehace con los valores vigentes (`least`
 * ignora los nulos: sin cierre ni duración no vence). Quien cambia las fechas llama antes a `cerrarVencidos`: un intento
 * cuyo tiempo ya había pasado no se reabre porque el plazo se alargue.
 */
export async function reajustarPlazos(cliente: Cliente, asignacionId: string) {
  await cliente.query(
    `UPDATE public.examen_intento i
        SET vence_en = least(i.iniciado_en + make_interval(mins => c.duracion_min), a.fecha_vencimiento)
       FROM public.asignacion a
       LEFT JOIN public.examen_config c ON c.asignacion_id = a.id
      WHERE a.id = $1 AND i.asignacion_id = a.id AND i.estado = 'en_curso'`,
    [asignacionId],
  );
}

/** Después de corregir una clave o los puntos: recalifica lo automático y rehace las notas. */
export async function recalificarExamen(cliente: Cliente, asignacionId: string) {
  const preguntas = await preguntasDeExamen(cliente, asignacionId);
  const { rows } = await cliente.query<{ id: string; estudiante_id: string }>(
    `SELECT id, estudiante_id FROM public.examen_intento WHERE asignacion_id = $1 AND estado <> 'en_curso'`,
    [asignacionId],
  );
  for (const intento of rows) {
    await calificarRespuestas(cliente, intento.id, preguntas, true);
    await recalcularIntento(cliente, intento.id, asignacionId);
  }
  for (const estudianteId of new Set(rows.map((r) => r.estudiante_id))) {
    await recalcularEntrega(cliente, asignacionId, estudianteId);
  }
}

/** Tras una nota a mano. */
/** `aviso`: el texto de la campana para el estudiante cuando la nota queda cerrada (lo traduce quien llama). */
export async function trasCalificarAMano(cliente: Cliente, intentoId: string, aviso: string) {
  const { rows } = await cliente.query<{ asignacion_id: string; estudiante_id: string }>(
    `SELECT asignacion_id, estudiante_id FROM public.examen_intento WHERE id = $1`,
    [intentoId],
  );
  if (!rows[0]) return;
  const { rows: antes } = await cliente.query<{ estado: string }>(`SELECT estado FROM public.examen_intento WHERE id = $1`, [intentoId]);
  await recalcularIntento(cliente, intentoId, rows[0].asignacion_id);
  await recalcularEntrega(cliente, rows[0].asignacion_id, rows[0].estudiante_id);
  // La última revisión a mano cierra la nota: se avisa al estudiante UNA vez (al pasar de «entregado» a
  // «calificado»; corregir después una nota ya cerrada no vuelve a avisar).
  if (antes[0]?.estado === "entregado") {
    await cliente.query(
      `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
       SELECT u.id, a.titulo, $2, 'tarea', '/portal/estudiante/examenes/intento/' || i.id
         FROM public.examen_intento i
         JOIN public.asignacion a ON a.id = i.asignacion_id
         JOIN public.estudiante e ON e.id = i.estudiante_id
         JOIN public.usuario u ON u.id = e.usuario_id
        WHERE i.id = $1 AND i.estado = 'calificado' AND u.activo`,
      [intentoId, aviso],
    );
  }
}
