import webpush from "web-push";

import { consultar } from "@/lib/db";
import { esServicioDePush } from "@/lib/push-servicios";

/**
 * Envío de Web Push con las claves VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
 * Sin claves no se envía nada (devuelve `false`): el portal funciona igual, solo sin push.
 *
 * Una suscripción que el servicio de push da por muerta (404/410: se desinstaló la app o se quitó el permiso)
 * se desactiva para no seguir intentándolo.
 */

export type Aviso = { titulo: string; cuerpo: string; url: string; etiqueta?: string; /** Segundos que el aviso espera a un teléfono sin señal. */ vigencia?: number };

let configurado: boolean | null = null;

function configurar(): boolean {
  if (configurado !== null) return configurado;

  const publica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privada = process.env.VAPID_PRIVATE_KEY;

  configurado = Boolean(publica && privada);
  if (configurado) webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:info@globaleffect.org", publica!, privada!);

  return configurado;
}

export const pushDisponible = () => configurar();

/** Manda un aviso a todos los dispositivos activos de una persona. Devuelve cuántos lo recibieron. */
export async function enviarPush(usuarioId: string, { vigencia = 3600, ...aviso }: Aviso): Promise<number> {
  if (!configurar()) return 0;

  const subs = (
    await consultar<{ endpoint: string; p256dh: string; auth: string }>(
      `SELECT endpoint, p256dh, auth FROM usuario_push_subscription WHERE usuario_id = $1 AND activa`,
      [usuarioId],
    )
  ).filter((s) => esServicioDePush(s.endpoint));

  if (subs.length === 0) return 0;
  // El número de avisos sin leer viaja con el push: el service worker lo pone en el icono de la app
  // instalada, que es donde se mira en el teléfono con el portal cerrado.
  const [fila] = await consultar<{ n: number }>(
    `SELECT count(*)::int AS n FROM notificacion WHERE usuario_id = $1 AND NOT leida`,
    [usuarioId],
  );
  const cuerpo = JSON.stringify({ ...aviso, sinLeer: fila?.n ?? 0 });
  let enviados = 0;

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, cuerpo, { TTL: vigencia, urgency: "high" });
        enviados += 1;
      } catch (error) {
        const { statusCode: estado, body } = error as { statusCode?: number; body?: unknown };
        // 404/410: suscripción muerta. 403 de Google o 400 «VapidPkHashMismatch» de Apple: se hizo con otra clave
        // VAPID y no volverá a valer nunca; al reactivar las notificaciones el navegador crea una nueva.
        const otraClave = (estado === 403 || estado === 400) && /vapid/i.test(String(body ?? ""));

        if (estado === 404 || estado === 410 || otraClave) {
          await consultar(`UPDATE usuario_push_subscription SET activa = false, updated_at = now() WHERE endpoint = $1`, [s.endpoint]);
        } else {
          console.error("[push] no se pudo enviar", estado, error);
        }
      }
    }),
  );

  return enviados;
}
