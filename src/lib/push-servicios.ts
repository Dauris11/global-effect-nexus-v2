/** Servicios de push de los navegadores: una suscripción de verdad siempre apunta a uno de estos. */
const SERVICIOS_EXACTOS = ["fcm.googleapis.com", "updates.push.services.mozilla.com"];
const SERVICIOS_POR_DOMINIO = [".push.apple.com", ".notify.windows.com", ".push.services.mozilla.com"];

/** Teléfono, computadora, tableta y alguna reinstalación: más allá, las más viejas ya no se usan. */
export const MAXIMO_SUSCRIPCIONES_PUSH = 10;

export function esServicioDePush(endpoint: string): boolean {
  let url: URL;

  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }

  return (
    url.protocol === "https:" &&
    url.port === "" &&
    !url.username &&
    !url.password &&
    (SERVICIOS_EXACTOS.includes(url.hostname) || SERVICIOS_POR_DOMINIO.some((d) => url.hostname.endsWith(d)))
  );
}
