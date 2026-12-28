import { after } from "next/server";

import { consultar, consultarUna } from "@/lib/db";
import { vaciarColaCorreo } from "@/server/correos/cola";
import { programarDespachoPush } from "@/server/push/despacho";

export type PushSubscriptionInput = {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
};

/**
 * Registra el vaciado de `correo_cola` en `after()` (síncrono dentro de Server
 * Actions) para no retrasar la respuesta ni depender de `await`.
 */
export function programarDespachoCorreo(limite = 25): void {
  const ejecutar = async () => {
    try {
      await vaciarColaCorreo(limite);
    } catch (error) {
      console.error("[correos] fallo al despachar cola", error);
    }
  };

  try {
    after(ejecutar);
  } catch {
    void ejecutar();
  }
}

/**
 * Programa el vaciado de `correo_cola` en segundo plano sin retrasar la
 * respuesta al usuario. Usa `after()` de Next.js dentro de peticiones web para
 * que el runtime serverless no congele el envío antes de terminar, y cae a
 * ejecución directa fuera de un request (scripts o cron).
 */
export async function despacharColaCorreo(limite = 25): Promise<void> {
  const ejecutar = async () => {
    try {
      await vaciarColaCorreo(limite);
    } catch (error) {
      console.error("[correos] fallo al despachar cola", error);
    }
  };

  try {
    after(ejecutar);
  } catch {
    await ejecutar();
  }
}

/**
 * Guarda o reactiva una suscripción de Web Push para un usuario.
 */
export async function registrarSuscripcionPush(
  usuarioId: string,
  sub: PushSubscriptionInput,
): Promise<void> {
  await consultar(
    `INSERT INTO public.usuario_push_subscription (
       usuario_id, endpoint, p256dh, auth, user_agent, activa
     ) VALUES ($1, $2, $3, $4, $5, true)
     ON CONFLICT (endpoint) DO UPDATE
        SET usuario_id = EXCLUDED.usuario_id,
            p256dh = EXCLUDED.p256dh,
            auth = EXCLUDED.auth,
            user_agent = coalesce(EXCLUDED.user_agent, usuario_push_subscription.user_agent),
            activa = true,
            updated_at = now()`,
    [usuarioId, sub.endpoint, sub.p256dh, sub.auth, sub.userAgent ?? null],
  );
}

/**
 * Desactiva una suscripción cuando el usuario revoca permisos o el endpoint caduca.
 */
export async function desactivarSuscripcionPush(endpoint: string, usuarioId: string): Promise<void> {
  await consultar(
    `UPDATE public.usuario_push_subscription
        SET activa = false, updated_at = now()
      WHERE endpoint = $1 AND usuario_id = $2`,
    [endpoint, usuarioId],
  );
}

/**
 * Envía una notificación interna. Si `tipo` está habilitado para correo, el
 * trigger de `public.notificacion` lo encola y aquí se dispara el envío.
 */
export async function notificarUsuario({
  usuarioId,
  titulo,
  mensaje,
  tipo = "info",
  enlace,
}: {
  usuarioId: string;
  titulo: string;
  mensaje: string;
  tipo?: string;
  enlace?: string | null;
}): Promise<string> {
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO public.notificacion (usuario_id, titulo, mensaje, tipo, enlace)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [usuarioId, titulo, mensaje, tipo, enlace ?? null],
  );

  await despacharColaCorreo();
  // Si el aviso es urgente, sale por push en el próximo despacho (que este mismo aviso programa).
  programarDespachoPush();

  return fila?.id ?? "";
}

/**
 * Encola un correo transaccional en `correo_cola` y programa su envío inmediato.
 */
export async function encolarCorreo({
  destinatario,
  asunto,
  cuerpoHtml,
  cuerpoTexto,
  adjuntos,
  tipo,
  inmediato = true,
}: {
  destinatario: string;
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto?: string;
  adjuntos?: unknown;
  tipo?: string;
  inmediato?: boolean;
}): Promise<string> {
  const fila = await consultarUna<{ id: string }>(
    `INSERT INTO public.correo_cola (
       destinatario, asunto, cuerpo_html, cuerpo_texto, adjuntos, tipo
     ) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      destinatario.trim().toLowerCase(),
      asunto,
      cuerpoHtml,
      cuerpoTexto ?? null,
      adjuntos ? JSON.stringify(adjuntos) : null,
      tipo ?? null,
    ],
  );

  if (inmediato) {
    await despacharColaCorreo();
  }

  return fila?.id ?? "";
}
