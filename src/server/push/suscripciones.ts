import { consultar } from "@/lib/db";
import { MAXIMO_SUSCRIPCIONES_PUSH } from "@/lib/push-servicios";

/** Deja activas las suscripciones más recientes de una cuenta y apaga las que pasan del tope. */
export async function recortarSuscripciones(usuarioId: string): Promise<void> {
  await consultar(
    `UPDATE usuario_push_subscription SET activa = false, updated_at = now()
      WHERE endpoint IN (SELECT endpoint FROM usuario_push_subscription
                          WHERE usuario_id = $1 AND activa
                          ORDER BY updated_at DESC, endpoint
                         OFFSET $2)`,
    [usuarioId, MAXIMO_SUSCRIPCIONES_PUSH],
  );
}
