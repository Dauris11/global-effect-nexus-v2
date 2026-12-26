/**
 * Entrar con Google desde la app de escritorio. Google no deja iniciar sesión en una ventana incrustada, así que se hace en
 * el navegador y se vuelve con un enlace propio. Los dos valores se repiten en `desktop/config.mjs`.
 */
const ENLACE_APP = "globaleffect://entrar";

/** La app lo añade a su identificación cuando sabe volver del navegador. */
export const MARCA_APP = "PortalEscritorio/";

export const esAppDeEscritorio = (agente: string | null) => Boolean(agente?.includes(MARCA_APP));

/**
 * Lo que vuelve es el código de un solo uso, no la sesión: solo sirve junto al verificador que se quedó en la app (PKCE),
 * de modo que ni el navegador ni otro programa que lo viera podrían entrar con él.
 */
export function enlaceDeVuelta(codigo?: string, siguiente?: string): string {
  const q = new URLSearchParams();
  if (codigo) q.set("code", codigo);
  if (codigo && siguiente) q.set("next", siguiente);
  return q.size ? `${ENLACE_APP}?${q}` : ENLACE_APP;
}
