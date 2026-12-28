import { isIP } from "node:net";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import { COOKIE_RECORDAR, opcionesSegunConfianza } from "@/lib/sesion-recordada";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 *
 * Hay que crearlo por petición (nunca guardarlo en una variable de módulo):
 * lleva las cookies de sesión de quien hace la petición, y compartirlo entre
 * peticiones filtraría la sesión de un usuario a otro.
 */
export async function crearClienteServidor() {
  return crear(requerido("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"));
}

/**
 * Solo para entrar con contraseña. Todas las entradas salen del servidor, así que Supabase las cuenta como una sola dirección
 * y frena a un liceo entero; con `Sb-Forwarded-For` cuenta la de cada quien. Supabase solo acepta esa cabecera con la clave
 * secreta, por eso va en un cliente aparte que no se usa para nada más. Apagado sin `SUPABASE_IP_REAL=1`, y solo en Vercel,
 * que es quien escribe la dirección y no deja falsificarla.
 */
export async function crearClienteDeEntrada(ip: string) {
  const secreto = process.env.SUPABASE_SECRET_KEY?.trim();

  if (process.env.SUPABASE_IP_REAL?.trim() !== "1" || !process.env.VERCEL || !secreto?.startsWith("sb_secret_") || !isIP(ip)) {
    return crearClienteServidor();
  }

  return crear(secreto, { "Sb-Forwarded-For": ip });
}

async function crear(clave: string, headers?: Record<string, string>) {
  const almacenCookies = await cookies();

  return createServerClient(
    requerido("NEXT_PUBLIC_SUPABASE_URL"),
    clave,
    {
      ...(headers && { global: { headers } }),
      cookies: {
        getAll() {
          return almacenCookies.getAll();
        },
        setAll(cookiesNuevas) {
          try {
            const recordar = almacenCookies.get(COOKIE_RECORDAR)?.value;

            for (const { name, value, options } of cookiesNuevas) {
              almacenCookies.set(name, value, opcionesSegunConfianza(options, recordar));
            }
          } catch {
            // Los Server Components de solo lectura no pueden escribir cookies.
            // No es un fallo: el refresco de sesión ya lo hace `src/proxy.ts`.
          }
        },
      },
    },
  );
}

function requerido(clave: string): string {
  const valor = process.env[clave];

  if (!valor) {
    throw new Error(`Falta la variable de entorno ${clave} (ver .env.example).`);
  }

  return valor;
}
