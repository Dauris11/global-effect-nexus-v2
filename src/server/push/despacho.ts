import { after } from "next/server";

import { consultar, consultarUna } from "@/lib/db";
import { enviarPush, pushDisponible } from "@/server/push/envio";
import { guardarRecordatorios, recordatoriosDeAhora } from "@/server/push/recordatorios";

/**
 * Despacho de avisos al teléfono. Lo dispara la actividad del portal (cada página lo programa con `after()`) y, para que
 * también salga con el portal cerrado, un cron por minuto a `/api/cron/correos?rapido=1` (Supabase › Integrations › Cron).
 *
 * TODO lo que entra en la campana sale también al teléfono (decisión de la Fundación, 22 dic 2026; antes solo lo urgente).
 * Los recordatorios (`recordatorios.ts`) entran en la campana y salen por el mismo camino; llevan un candado en
 * `push_despacho` para que se miren como mucho una vez por minuto.
 */

/** Cuántos avisos toma cada vuelta y cuántos manda a la vez: si la función se corta, solo se pierde una vuelta. */
const POR_VUELTA = 100;
const A_LA_VEZ = 10;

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

/**
 * Los avisos de la campana que aún no han salido. Sin candado: un aviso creado segundos después de abrir una página se
 * quedaba esperando a que alguien volviera a entrar, y no llegaba al teléfono. Aquí no hace falta: la propia UPDATE
 * reparte cada aviso a un solo despacho, y cuando no hay nada pendiente es una lectura por índice.
 */
async function despacharAvisos(): Promise<void> {
  if (!(await consultarUna(`SELECT 1 FROM notificacion WHERE push_enviado_en IS NULL LIMIT 1`))) return;
  // Lo de hace más de un día ya no es noticia: se da por atendido.
  await consultar(`UPDATE notificacion SET push_enviado_en = now() WHERE push_enviado_en IS NULL AND created_at <= now() - interval '1 day'`);

  for (;;) {
    const avisos = await consultar<{ id: string; usuario_id: string; titulo: string; mensaje: string; enlace: string | null; tipo: string }>(
      `UPDATE notificacion SET push_enviado_en = now()
        WHERE id IN (SELECT id FROM notificacion WHERE push_enviado_en IS NULL ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED)
        RETURNING id, usuario_id, titulo, mensaje, enlace, tipo`,
      [POR_VUELTA],
    );

    for (let i = 0; i < avisos.length; i += A_LA_VEZ) {
      await Promise.all(
        avisos.slice(i, i + A_LA_VEZ).map((a) =>
          enviarPush(a.usuario_id, {
            titulo: a.titulo,
            cuerpo: a.mensaje,
            url: a.enlace ?? "/inicio",
            etiqueta: `aviso-${a.id}`,
            // Que una clase o una reunión empieza no sirve de nada al día siguiente; lo demás espera a que haya señal.
            vigencia: a.tipo === "clase" || a.tipo === "reunion" ? 3600 : 86_400,
          }).catch((error) => console.error("[push] aviso", error)),
        ),
      );
    }
    if (avisos.length < POR_VUELTA) return;
  }
}

export async function despacharPush(): Promise<void> {
  // Primero los recordatorios, y aunque no haya push: en la campana sirven igual.
  if (await tomarTurno()) await guardarRecordatorios(await recordatoriosDeAhora()).catch((error) => console.error("[recordatorios]", error));
  if (pushDisponible()) await despacharAvisos();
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
