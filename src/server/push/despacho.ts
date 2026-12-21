import { after } from "next/server";

import { consultar, consultarUna } from "@/lib/db";
import { enviarPush, pushDisponible } from "@/server/push/envio";

/**
 * Despacho de lo URGENTE por push (decisión de la Fundación, dic 2026). El plan de Vercel solo permite un cron
 * diario, así que el despacho lo dispara la actividad del portal (cada página del portal lo programa con
 * `after()`), con un candado en `push_despacho` para que corra como mucho una vez por minuto. El cron diario
 * queda de respaldo.
 *
 * Qué sale por push:
 *   1. Avisos de la campana de tipo solicitud, rendición, reunión y transporte (aprobar, decisión, convocatoria;
 *      de transporte solo los de la espera de la noche: «todos listos» al chofer y «te marcaron fuera»).
 *   2. Reunión que empieza en los próximos 15 minutos (hora de La Vega), a sus participantes con cuenta.
 *   3. Tareas que vencen hoy: un resumen por persona, una vez al día, desde las 7:00.
 */

const TIPOS_URGENTES = ["solicitud", "rendicion", "reunion", "transporte"];
const HOY_RD = "(now() AT TIME ZONE 'America/Santo_Domingo')";

/**
 * Última vez que ESTA instancia intentó el candado. El candado vive en la base (hay varias instancias), pero
 * sin este filtro cada página vista era una escritura en `push_despacho` aunque casi siempre perdiera.
 */
let ultimoIntentoLocal = 0;

/** Toma el candado si pasó más de un minuto desde el último despacho. */
async function tomarTurno(): Promise<boolean> {
  if (Date.now() - ultimoIntentoLocal < 60_000) return false;

  ultimoIntentoLocal = Date.now();

  const fila = await consultarUna<{ id: number }>(
    `UPDATE push_despacho SET ultimo = now() WHERE id = 1 AND ultimo < now() - interval '1 minute' RETURNING id`,
  );

  return Boolean(fila);
}

/** Anota una clave de recordatorio; `false` si ya estaba (ya se mandó). */
async function primeraVez(clave: string): Promise<boolean> {
  const fila = await consultarUna<{ clave: string }>(
    `INSERT INTO push_recordatorio (clave) VALUES ($1) ON CONFLICT DO NOTHING RETURNING clave`,
    [clave],
  );

  return Boolean(fila);
}

export async function despacharPush(): Promise<void> {
  if (!pushDisponible() || !(await tomarTurno())) return;

  // 1. Avisos urgentes pendientes (se marcan primero: si dos despachos se cruzan, nadie recibe dos veces).
  const avisos = await consultar<{ id: string; usuario_id: string; titulo: string; mensaje: string; enlace: string | null; tipo: string }>(
    `UPDATE notificacion SET push_enviado_en = now()
      WHERE push_enviado_en IS NULL
        AND tipo = ANY($1)
        AND created_at > now() - interval '1 day'
      RETURNING id, usuario_id, titulo, mensaje, enlace, tipo`,
    [TIPOS_URGENTES],
  );
  // Lo no urgente se descarta para que no se quede pendiente para siempre.
  await consultar(`UPDATE notificacion SET push_enviado_en = now() WHERE push_enviado_en IS NULL AND NOT (tipo = ANY($1))`, [TIPOS_URGENTES]);

  for (const a of avisos) {
    await enviarPush(a.usuario_id, { titulo: a.titulo, cuerpo: a.mensaje, url: a.enlace ?? "/inicio", etiqueta: `aviso-${a.id}` });
  }

  // 2. Reuniones que empiezan en los próximos 15 minutos.
  const reuniones = await consultar<{ reunion_id: string; usuario_id: string; titulo: string; hora: string }>(
    `SELECT DISTINCT r.id AS reunion_id, u.usuario_id, r.titulo, to_char(r.hora_inicio, 'HH24:MI') AS hora
       FROM reunion r
       JOIN LATERAL (
              SELECT r.organizador_usuario_id AS usuario_id
              UNION SELECT rp.usuario_id FROM reunion_participante rp WHERE rp.reunion_id = r.id AND rp.usuario_id IS NOT NULL
            ) u ON TRUE
      WHERE r.estado IN ('programada', 'reprogramada')
        AND r.fecha = ${HOY_RD}::date
        AND r.hora_inicio BETWEEN ${HOY_RD}::time AND (${HOY_RD} + interval '15 minutes')::time`,
  );

  for (const r of reuniones) {
    if (await primeraVez(`reunion:${r.reunion_id}:${r.usuario_id}`)) {
      await enviarPush(r.usuario_id, { titulo: r.titulo, cuerpo: `Empieza a las ${r.hora}`, url: "/calendario/reuniones", etiqueta: `reunion-${r.reunion_id}` });
    }
  }

  // 3. Tareas que vencen hoy: un resumen por persona, una vez al día, desde las 7:00 de La Vega.
  const tareas = await consultar<{ usuario_id: string; n: number; dia: string }>(
    `SELECT ta.usuario_id, count(*)::int AS n, ${HOY_RD}::date::text AS dia
       FROM tarea t
       JOIN tarea_asignado ta ON ta.tarea_id = t.id
      WHERE t.fecha_limite::date = ${HOY_RD}::date
        AND t.estado NOT IN ('completada', 'cancelada')
        AND extract(hour FROM ${HOY_RD}) >= 7
      GROUP BY ta.usuario_id, dia`,
  );

  for (const t of tareas) {
    if (await primeraVez(`tareas:${t.dia}:${t.usuario_id}`)) {
      await enviarPush(t.usuario_id, {
        titulo: t.n === 1 ? "Una tarea vence hoy" : `${t.n} tareas vencen hoy`,
        cuerpo: "Ábrelas en tu inicio.",
        url: "/inicio",
        etiqueta: `tareas-${t.dia}`,
      });
    }
  }
}

/** Programa el despacho al terminar la respuesta (no la retrasa). Fuera de una petición corre directo. */
export function programarDespachoPush(): void {
  const ejecutar = async () => {
    try {
      await despacharPush();
    } catch (error) {
      console.error("[push] fallo al despachar", error);
    }
  };

  try {
    after(ejecutar);
  } catch {
    void ejecutar();
  }
}
