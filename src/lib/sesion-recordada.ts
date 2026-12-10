/**
 * «Confiar en este dispositivo» en el acceso. Con la marca (por defecto) la sesión de Supabase
 * vive en cookies persistentes: cerrar la app o el navegador no obliga a entrar otra vez, y el
 * formulario recuerda la cuenta. Sin la marca, la cookie `ge-recordar=0` hace que las cookies de
 * sesión se escriban sin fecha de caducidad: se borran al cerrar el navegador.
 *
 * No toca el segundo paso: su «Confiar en este dispositivo» sigue durando hasta cerrar sesión.
 */
export const COOKIE_RECORDAR = "ge-recordar";

type OpcionesCookie = { maxAge?: number; expires?: Date | string | number } & Record<string, unknown>;

/** Opciones de una cookie de sesión según la preferencia: sin caducidad si no se confía. */
export function opcionesSegunConfianza<T extends OpcionesCookie>(opciones: T, recordar: string | undefined): T {
  if (recordar !== "0") return opciones;

  const { maxAge: _maxAge, expires: _expires, ...resto } = opciones;

  return resto as T;
}
