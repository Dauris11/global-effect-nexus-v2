import { permitirFrecuencia } from "@/lib/frecuencia";
import { comprobarPersona } from "@/lib/turnstile";

const VENTANA_MS = 10 * 60_000;

/** Un liceo entero sale por la misma dirección: con la persona comprobada, el tope da para un grupo. */
export const TOPE_COMPROBADO = 60;

/**
 * La puerta de los formularios sin sesión (comida y transporte): quién llena y cuántas veces desde la misma dirección. El
 * tope amplio pide las dos cosas, así que sin Turnstile, o si no contesta, sigue el estrecho de siempre.
 */
export async function pasaPuertaPublica(clave: string, topeEstrecho: number, respuesta: string | null | undefined): Promise<"pasa" | "tope" | "no_persona"> {
  // Antes de preguntarle a Cloudflare: si no, un programa nos haría una consulta por intento.
  if (!(await permitirFrecuencia(`${clave}:intentos`, TOPE_COMPROBADO * 2, VENTANA_MS))) return "tope";
  const quien = await comprobarPersona(respuesta);

  if (quien === "programa") return "no_persona";
  if (quien === "persona") return (await permitirFrecuencia(`${clave}:comprobado`, TOPE_COMPROBADO, VENTANA_MS)) ? "pasa" : "tope";

  return (await permitirFrecuencia(clave, topeEstrecho, VENTANA_MS)) ? "pasa" : "tope";
}
