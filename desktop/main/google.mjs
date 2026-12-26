import { PROTOCOLO } from "../config.mjs";

/**
 * Entrar con Google. Google no lo permite en una ventana incrustada: se hace en el navegador de la persona y se vuelve con
 * `globaleffect://entrar?code=…`. Ese código es de un solo uso y solo vale con el verificador que quedó en la app.
 *
 * Solo se atiende una vuelta que la app haya pedido: si no, cualquier página podría sacar a alguien de lo que está haciendo.
 */
const PLAZO = 10 * 60_000;

export function crearEntrada(portal, ahora = Date.now) {
  let pedida = 0;
  return {
    /** La dirección que se abre en el navegador, o `null` si la navegación no es el inicio con Google. */
    salida(url) {
      const u = URL.parse(url);
      const vuelta = u?.protocol === "https:" && u.pathname === "/auth/v1/authorize" ? URL.parse(u.searchParams.get("redirect_to")) : null;
      if (vuelta?.origin !== portal || vuelta.pathname !== "/auth/callback") return null;
      vuelta.searchParams.set("app", "1");
      u.searchParams.set("redirect_to", vuelta.href);
      pedida = ahora();
      return u.href;
    },
    /** La página del portal que termina de entrar, o `null` si no se había pedido. */
    vuelta(enlace) {
      const u = URL.parse(enlace);
      if (u?.protocol !== `${PROTOCOLO}:` || u.hostname !== "entrar" || !pedida || ahora() - pedida > PLAZO) return null;
      pedida = 0;
      const codigo = u.searchParams.get("code");
      if (!codigo) return `${portal}/login?error=oauth`;
      const q = new URLSearchParams({ code: codigo });
      const siguiente = u.searchParams.get("next");
      if (siguiente) q.set("next", siguiente);
      return `${portal}/auth/callback?${q}`;
    },
  };
}
