/**
 * Dirección del portal. No es secreta. Cuando exista el dominio propio se cambia aquí y se publica otra versión.
 * Este instalador no lleva ninguna clave: quien entra lo hace con su cuenta, dentro del propio portal.
 */
export const PORTAL = "https://global-effect-nexus-v2.vercel.app";

/** Días que la copia de la PC se puede ver sin haber hablado con el portal. */
export const DIAS_SIN_CONEXION = 14;

/** De dónde se bajan las versiones nuevas. El repositorio es público: sin credenciales. */
export const VERSIONES = "https://github.com/Dauris11/global-effect-nexus-v2/releases";

/** Enlace con el que el navegador devuelve a la app tras entrar con Google. Lo usa `src/lib/app-escritorio.ts`. */
export const PROTOCOLO = "globaleffect";
export const MARCA = "PortalEscritorio/1";
