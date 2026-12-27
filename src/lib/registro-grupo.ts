import { cedulaConGuiones, soloDigitos } from "@/lib/expediente-papel";

/** 24 bytes al azar en base64url: la llave de la página pública de un grupo. */
export const TOKEN_REGISTRO = /^[A-Za-z0-9_-]{32}$/;

const RUTA = /^\/(?:(?:es|en)\/)?registro\/([A-Za-z0-9_-]{32})$/;

/** El token si la ruta es la de un registro de grupo (con o sin idioma). */
export const tokenDeRuta = (ruta: string | null | undefined): string | null => RUTA.exec(ruta ?? "")?.[1] ?? null;

export type DatosRegistro = { nombre: string; cedula: string };

/**
 * Nombre completo (al menos dos palabras: los nombres de pila se repiten) y cédula de 11 dígitos, o un pasaporte.
 * Devuelve qué campo está mal, para señalarlo.
 */
export function validarRegistro(nombre: string, cedula: string): DatosRegistro | "nombre" | "cedula" {
  const n = nombre.normalize("NFC").replace(/\s+/g, " ").trim();
  const c = cedula.trim().toUpperCase();

  if (n.length < 5 || n.length > 160 || !/^[\p{L}\p{M}'’.\- ]+$/u.test(n) || n.split(" ").length < 2) return "nombre";
  if (/^[\d\s-]+$/.test(c)) return soloDigitos(c).length === 11 ? { nombre: n, cedula: cedulaConGuiones(c) } : "cedula";

  // Pasaporte: letras y números, como está escrito.
  return /^(?=.*\d)[A-Z0-9]{6,20}$/.test(c) ? { nombre: n, cedula: c } : "cedula";
}
