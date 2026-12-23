import { after } from "next/server";

import { consultar, consultarUna } from "@/lib/db";
import { enviarPush, pushDisponible } from "@/server/push/envio";

/**
 * Despacho de lo URGENTE por push (decisión de la Fundación, dic 2026). Lo dispara la actividad del portal (cada
 * página lo programa con `after()`) y, para que también salga con el portal cerrado, un cron por minuto a
 * `/api/cron/correos?rapido=1` (Supabase › Integrations › Cron). Los recordatorios llevan un candado en
 * `push_despacho` para que se miren como mucho una vez por minuto.
 *
 * Qué sale por push:
 *   1. Avisos de la campana de tipo solicitud, rendición, reunión y transporte (aprobar, decisión, convocatoria;
 *      de transporte solo los de la espera de la noche: «todos listos» al chofer y «te marcaron fuera»).
 *   2. Recordatorio de reunión a los minutos que se eligieron al agendarla (hora de La Vega), con aviso en la campana.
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

/**
 * Los avisos de la campana que aún no han salido. Sin candado: un aviso creado segundos después de abrir una página se
 * quedaba esperando a que alguien volviera a entrar, y no llegaba al teléfono. Aquí no hace falta: la propia UPDATE
 * reparte cada aviso a un solo despacho, y cuando no hay nada pendiente es una lectura por índice.
 */
async function despacharAvisos(): Promise<void> {
  if (!(await consultarUna(`SELECT 1 FROM notificacion WHERE push_enviado_en IS NULL LIMIT 1`))) return;
  const avisos = await consultar<{ id: string; usuario_id: string; titulo: string; mensaje: string; enlace: string | null; tipo: string }>(
    `UPDATE notificacion SET push_enviado_en = now()
      WHERE push_enviado_en IS NULL
        AND tipo = ANY($1)
        AND created_at > now() - interval '1 day'
      RETURNING id, usuario_id, titulo, mensaje, enlace, tipo`,
    [TIPOS_URGENTES],
  );
  // Lo no urgente (y lo de hace más de un día) se descarta para que no se quede pendiente para siempre.
  await consultar(
    `UPDATE notificacion SET push_enviado_en = now()
      WHERE push_enviado_en IS NULL AND (NOT (tipo = ANY($1)) OR created_at <= now() - interval '1 day')`,
    [TIPOS_URGENTES],
  );

  for (const a of avisos) {
    await enviarPush(a.usuario_id, { titulo: a.titulo, cuerpo: a.mensaje, url: a.enlace ?? "/inicio", etiqueta: `aviso-${a.id}` });
  }
}

export async function despacharPush(): Promise<void> {
  if (!pushDisponible()) return;
  await despacharAvisos();
  if (!(await tomarTurno())) return;

  // 2. Recordatorio de reunión, a los minutos que eligió quien la agendó (0212; antes 15 fijos). Se compara fecha y
  //    hora juntas (un aviso de 60 min a las 23:30 para una de las 00:15 cruza la medianoche) y llega también a los
  //    estudiantes convocados por su cuenta. La clave lleva fecha y hora: si se reprograma, se vuelve a avisar.
  const reuniones = await consultar<{
    reunion_id: string;
    usuario_id: string;
    titulo: string;
    fecha: string;
    hora: string;
    plataforma: string | null;
    lee_reuniones: boolean;
  }>(
    `SELECT DISTINCT r.id AS reunion_id, u.usuario_id, r.titulo, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(r.hora_inicio, 'HH24:MI') AS hora, r.plataforma,
            EXISTS (SELECT 1 FROM usuario us JOIN rol_permiso rp ON rp.rol_id = us.rol_id
                      JOIN permiso p ON p.id = rp.permiso_id
                     WHERE us.id = u.usuario_id AND p.codigo = 'reuniones.leer') AS lee_reuniones
       FROM reunion r
       JOIN LATERAL (
              SELECT r.organizador_usuario_id AS usuario_id
              UNION SELECT coalesce(rp.usuario_id, e.usuario_id)
                      FROM reunion_participante rp
                      LEFT JOIN estudiante e ON e.id = rp.estudiante_id
                     WHERE rp.reunion_id = r.id
            ) u ON u.usuario_id IS NOT NULL
      WHERE r.estado IN ('programada', 'reprogramada')
        AND r.recordatorio_min IS NOT NULL
        AND r.fecha BETWEEN ${HOY_RD}::date AND ${HOY_RD}::date + 1
        AND (r.fecha + r.hora_inicio) BETWEEN ${HOY_RD} AND ${HOY_RD} + make_interval(mins => r.recordatorio_min)`,
  );

  for (const r of reuniones) {
    if (!(await primeraVez(`reunion:${r.reunion_id}:${r.fecha}T${r.hora}:${r.usuario_id}`))) continue;

    // La sala nativa la abre cualquier convocado; si no, a la lista de reuniones o al calendario según su rol.
    const url = r.plataforma === "nativa" ? `/calendario/reuniones/sala/${r.reunion_id}` : r.lee_reuniones ? "/calendario/reuniones" : "/calendario";
    const cuerpo = `Empieza el ${r.fecha} a las ${r.hora}`;

    // A la campana también, ya marcada como enviada: si no, el paso 1 la mandaría por push otra vez.
    await consultar(
      `INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace, push_enviado_en)
       VALUES ($1, $2, $3, 'reunion', $4, now())`,
      [r.usuario_id, `Recordatorio: ${r.titulo}`, cuerpo, url],
    );
    await enviarPush(r.usuario_id, { titulo: r.titulo, cuerpo, url, etiqueta: `reunion-${r.reunion_id}` });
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
