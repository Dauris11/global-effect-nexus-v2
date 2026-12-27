import { consultarUna } from "@/lib/db";

/**
 * Por qué una persona ya autenticada no puede entrar al portal.
 *
 * Solo se llama DESPUÉS de autenticar bien (contraseña o Google correctos): antes
 * decir «no registrada» o «desactivada» le contaría a un desconocido qué correos
 * existen. `inactive` = hay fila pero `activo = false`; `notRegistered` = no hay fila
 * (o su rol no se reconoce). `pendingApproval` = se registró con el enlace de su grupo y falta que la aprueben.
 */
export async function motivoSinAcceso(
  authUserId: string,
): Promise<"notRegistered" | "pendingApproval" | "inactive" | "suspended"> {
  const fila = await consultarUna<{ activo: boolean; suspendida: boolean }>(
    "SELECT activo, (suspendido_en IS NOT NULL) AS suspendida FROM usuario WHERE auth_user_id = $1",
    [authUserId],
  ).catch(() => null);

  if (fila) return motivoDeFila(fila);
  const pendiente = await consultarUna("SELECT 1 FROM registro_solicitud WHERE auth_user_id = $1 AND estado = 'pendiente'", [authUserId]).catch(() => null);

  return pendiente ? "pendingApproval" : "notRegistered";
}

/**
 * Suspendida con motivo (0184) o desactivada de antes. El motivo NO se le muestra a la persona: es nota
 * interna de administración. Aparte de la consulta para poder probarla sin una identidad de Auth real.
 */
export function motivoDeFila(
  fila: { activo: boolean; suspendida: boolean } | null,
): "notRegistered" | "inactive" | "suspended" {
  if (!fila || fila.activo) return "notRegistered";

  return fila.suspendida ? "suspended" : "inactive";
}
