import { cookies } from "next/headers";

import { COOKIE_IDIOMA, type Locale } from "@/i18n/routing";
import { consultarUna } from "@/lib/db";

/**
 * Al entrar manda el idioma guardado en la cuenta, no el del navegador: deja la cookie puesta y lo devuelve para que la
 * redirección vaya ya en ese idioma. Se lee de la base y no de la sesión, que trae el de la cookie anterior.
 */
export async function ponerIdiomaDeLaCuenta(usuarioId: string): Promise<Locale> {
  const fila = await consultarUna<{ idioma: string }>("SELECT idioma FROM usuario WHERE id = $1", [usuarioId]);
  const idioma: Locale = fila?.idioma === "en" ? "en" : "es";
  const { name, ...opciones } = COOKIE_IDIOMA;

  (await cookies()).set(name, idioma, opciones);

  return idioma;
}
