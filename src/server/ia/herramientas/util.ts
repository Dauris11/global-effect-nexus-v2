import { consultarUna } from "@/lib/db";
import type { UsuarioConPermisos } from "@/lib/rbac";

export const FECHA = {
  type: "string",
  description: "Fecha en formato AAAA-MM-DD.",
} as const;

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const texto = (valor: unknown, maximo = 200): string =>
  typeof valor === "string" ? valor.trim().slice(0, maximo) : "";

export const frase = (es: string, en: string, idioma: "es" | "en"): string =>
  idioma === "en" ? en : es;

export function formulario(
  campos: Record<string, string | string[] | undefined>,
): FormData {
  const datos = new FormData();

  for (const [clave, valor] of Object.entries(campos)) {
    if (valor === undefined) continue;
    for (const v of Array.isArray(valor) ? valor : [valor]) datos.append(clave, v);
  }

  return datos;
}

/** Reloj de la base: el id de lo recién creado se busca por título y hora. */
export async function ahoraBD(): Promise<string> {
  const fila = await consultarUna<{ t: string }>("SELECT clock_timestamp()::text AS t");

  return fila!.t;
}

/** Aportes y becas en dinero: el developer no los ve, tampoco mirando como otro rol. */
export const veMontosDePatrocinio = (usuario: UsuarioConPermisos): boolean => (usuario.rolReal ?? usuario.rol) !== "developer";
