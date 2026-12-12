/**
 * Enlaces de videollamada de reuniones y clases (Meet, Zoom, Teams, Jitsi, Webex…).
 *
 * Desde el 12 dic 2026 el portal no aloja salas propias: quien organiza pega el enlace
 * de su plataforma y el portal lo abre en una ventana suya (`abrirVentanaLlamada`).
 * Meet y Teams se niegan a cargar dentro de otra web (X-Frame-Options: DENY), así que
 * un iframe no sirve; una ventana aparte sí, y la cámara y el micrófono los pide la
 * propia plataforma. Sin dependencias del servidor: lo usan acciones y componentes.
 */

export type ProveedorLlamada = "meet" | "zoom" | "teams" | "jitsi" | "webex" | "whereby" | "otro";

/** Hasta 500 caracteres: los enlaces de Teams son largos, pero no tanto. */
const MAXIMO_ENLACE = 500;

/**
 * El enlace como URL https válida, o `null`. Se aplica al guardar Y al pintar: así un
 * `javascript:` o un `http:` de datos viejos nunca termina en un `href`.
 */
export function enlaceSeguro(valor: string | null | undefined): string | null {
  const texto = valor?.trim();

  if (!texto || texto.length > MAXIMO_ENLACE) return null;

  try {
    const url = new URL(texto);

    const normal = url.toString();

    if (url.protocol !== "https:" || !url.hostname.includes(".") || normal.length > MAXIMO_ENLACE) return null;

    return normal;
  } catch {
    return null;
  }
}

function dominioEs(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith(`.${dominio}`);
}

/** De qué plataforma es el enlace: solo para la etiqueta del botón. */
export function proveedorDeEnlace(enlace: string): ProveedorLlamada {
  let host: string;

  try {
    host = new URL(enlace).hostname.toLowerCase();
  } catch {
    return "otro";
  }

  if (dominioEs(host, "meet.google.com")) return "meet";
  if (dominioEs(host, "zoom.us") || dominioEs(host, "zoom.com")) return "zoom";
  if (dominioEs(host, "teams.microsoft.com") || dominioEs(host, "teams.live.com")) return "teams";
  if (dominioEs(host, "meet.jit.si") || dominioEs(host, "8x8.vc")) return "jitsi";
  if (dominioEs(host, "webex.com")) return "webex";
  if (dominioEs(host, "whereby.com")) return "whereby";

  return "otro";
}

/**
 * La dirección que se abre en la ventana. Un enlace de Zoom `/j/<id>?pwd=…` lleva a una
 * página que intenta abrir la app de escritorio; `app.zoom.us/wc/join/<id>` es su cliente
 * web y corre en la propia ventana, que es lo que se busca. El resto se abre tal cual.
 */
export function urlParaNavegador(enlace: string): string {
  try {
    const url = new URL(enlace);

    if (proveedorDeEnlace(enlace) !== "zoom") return enlace;

    const reunion = url.pathname.match(/^\/(?:j|my)\/([\w.-]+)/);

    if (!reunion) return enlace;

    const web = new URL(`https://app.zoom.us/wc/join/${reunion[1]}`);
    const clave = url.searchParams.get("pwd");

    if (clave) web.searchParams.set("pwd", clave);

    return web.toString();
  } catch {
    return enlace;
  }
}

/**
 * Abre la llamada en una ventana del portal, sin barras, centrada y de buen tamaño. Debe
 * llamarse DENTRO del clic y sin `await` antes: si no, el bloqueador de ventanas la frena.
 * El nombre fijo por reunión hace que un segundo clic traiga la misma ventana al frente
 * en vez de abrir otra. Devuelve `false` si el navegador no la abrió.
 */
export function abrirVentanaLlamada(enlace: string, clave: string): boolean {
  const ancho = Math.min(1280, Math.round(window.screen.availWidth * 0.85));
  const alto = Math.min(860, Math.round(window.screen.availHeight * 0.85));
  const izquierda = Math.round((window.screen.availWidth - ancho) / 2);
  const arriba = Math.round((window.screen.availHeight - alto) / 2);
  const ventana = window.open(
    urlParaNavegador(enlace),
    `llamada-${clave.replace(/[^\w-]/g, "")}`,
    `popup,width=${ancho},height=${alto},left=${izquierda},top=${arriba}`,
  );

  if (!ventana) return false;

  ventana.focus();

  return true;
}
