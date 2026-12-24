import { getPathname } from "./navigation";
import { COOKIE_IDIOMA, type Locale } from "./routing";

/**
 * Cambia el idioma de toda la pantalla, con carga completa. Con la navegación del router quedaban textos del idioma
 * anterior en su caché. La cookie se escribe antes, así la dirección sin prefijo (español) ya se resuelve bien.
 */
export function cambiarIdiomaDePantalla(idioma: Locale, ruta: string): void {
  document.cookie = `${COOKIE_IDIOMA.name}=${idioma}; max-age=${COOKIE_IDIOMA.maxAge}; path=${COOKIE_IDIOMA.path}; samesite=${COOKIE_IDIOMA.sameSite}`;
  window.location.assign(getPathname({ href: `${ruta}${window.location.search}`, locale: idioma }));
}
