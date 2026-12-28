import { limpiarEnv } from "@/lib/correos-plantillas";

/**
 * Turnstile de Cloudflare: distingue a una persona de un programa en los formularios sin sesión. Es una capa ENCIMA del
 * tope por IP (`frecuencia.ts`), que en un liceo no basta: cien estudiantes salen por la misma IP.
 *
 * Apagado mientras no estén las DOS claves; con una sola, el formulario rechazaría a todo el mundo.
 */
const ESPERA_MS = 5000;

/**
 * `sin_comprobar` es «pasa, pero nadie lo comprobó»: Turnstile apagado, mal puesto o sin respuesta. Quien llama le deja el
 * tope estrecho; el amplio es solo para `persona`.
 */
export type Comprobacion = "persona" | "programa" | "sin_comprobar";

export async function comprobarPersona(respuesta: string | null | undefined): Promise<Comprobacion> {
  const secreto = limpiarEnv(process.env.TURNSTILE_SECRET_KEY);

  if (!secreto || !limpiarEnv(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)) return "sin_comprobar";
  if (!respuesta || respuesta.length > 2048) return "programa";

  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: secreto, response: respuesta }),
      signal: AbortSignal.timeout(ESPERA_MS),
      cache: "no-store",
    });
    const datos = (await r.json()) as { success: boolean; "error-codes"?: string[] };

    if (datos.success) return "persona";
    // Una clave mal copiada es culpa nuestra, no de quien llena el formulario: se avisa en el registro y se le deja pasar.
    if (datos["error-codes"]?.some((c) => c.endsWith("input-secret") || c === "internal-error")) {
      console.error("[turnstile] no se pudo comprobar", datos["error-codes"]);

      return "sin_comprobar";
    }

    return "programa";
  } catch (error) {
    // Si nuestro servidor no alcanza a Cloudflare, el estudiante no se queda sin almuerzo; el tope por IP sigue puesto.
    console.error("[turnstile] sin respuesta", error);

    return "sin_comprobar";
  }
}

/** Para lo que no tiene dos topes: pasa todo menos lo que Cloudflare dice que es un programa. */
export const esPersona = async (respuesta: string | null | undefined): Promise<boolean> => (await comprobarPersona(respuesta)) !== "programa";
