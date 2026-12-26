import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

import { dominioDefinitivo, ENTIDAD } from "@content/entidad";
import { COOKIE_IDIOMA, routing } from "@/i18n/routing";
import { esAppDeEscritorio } from "@/lib/app-escritorio";
import { refrescarSesion } from "@/lib/supabase/proxy";

/**
 * Proxy de Next.js 16 (lo que hasta la 15 era `middleware.ts`).
 *
 * Hace dos cosas, en este orden (más la cabecera `noindex` de los hosts *.vercel.app):
 *   1. next-intl resuelve el idioma y, si hace falta, redirige.
 *   2. Supabase refresca la sesión sobre esa misma respuesta.
 *
 * El orden importa: si Supabase escribiera cookies en una respuesta que
 * next-intl luego reemplaza por una redirección, la sesión renovada se
 * perdería.
 *
 * Aquí no se decide quién entra a dónde. Proteger rutas en el proxy es
 * frágil —depende de leer bien la URL— así que cada layout de portal valida
 * el rol contra la base de datos.
 */
const manejarIdioma = createMiddleware(routing);

/**
 * Países donde se entra en español cuando el navegador no dice su idioma. El idioma del navegador
 * manda siempre (lo resuelve next-intl con `Accept-Language`, y la elección guardada en la cookie
 * `NEXT_LOCALE` manda sobre todo); el país solo decide si ese dato falta.
 */
const PAISES_ESPANOL = new Set([
  "DO", "ES", "MX", "AR", "BO", "CL", "CO", "CR", "CU", "EC", "SV", "GT", "HN", "NI", "PA", "PY", "PE", "PR", "UY", "VE",
]);

function idiomaPorPais(request: NextRequest) {
  if (request.headers.get("accept-language")) return;

  // Cabecera de geolocalización de Vercel o de Cloudflare; en local no existe y se queda el español por defecto.
  const pais = request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry");

  if (pais) request.headers.set("accept-language", PAISES_ESPANOL.has(pais.toUpperCase()) ? "es" : "en");
}

/**
 * Solo una página abierta de verdad guarda el idioma. Next precarga en segundo plano los enlaces a la vista, y next-intl
 * escribía la cookie en cada precarga: al pasar a español, las que venían en camino la devolvían a inglés.
 */
function sinCookieEnPrecargas(request: NextRequest, respuesta: NextResponse) {
  const destino = request.headers.get("sec-fetch-dest");

  if (!destino || destino === "document") return;

  const otras = respuesta.headers.getSetCookie().filter((c) => !c.startsWith(`${COOKIE_IDIOMA.name}=`));

  // Aquí la única cookie es la del idioma; `x-middleware-set-cookie` es la copia interna que Next le pasa a la página.
  respuesta.headers.delete("set-cookie");
  respuesta.headers.delete("x-middleware-set-cookie");
  for (const c of otras) respuesta.headers.append("set-cookie", c);
}

export default async function proxy(original: NextRequest) {
  // La app de escritorio no enseña la portada: quien la instaló ya nos conoce. Va aquí y no en la app porque los enlaces
  // a «/» navegan sin salir de la página y la app no los vería. `/login` manda a Inicio a quien ya tiene sesión.
  const portada = /^\/(?:(es|en)\/?)?$/.exec(original.nextUrl.pathname);

  if (portada && esAppDeEscritorio(original.headers.get("user-agent"))) {
    const ingles = portada[1] === "en" || (!portada[1] && original.cookies.get(COOKIE_IDIOMA.name)?.value === "en");

    return NextResponse.redirect(new URL(ingles ? "/en/login" : "/login", original.url));
  }

  const request = new NextRequest(original);

  idiomaPorPais(request);
  const respuesta = manejarIdioma(request);

  sinCookieEnPrecargas(request, respuesta);

  const conSesion = await refrescarSesion(request, respuesta);

  // Un despliegue *.vercel.app o *.workers.dev que no es el dominio definitivo no debe indexarse: evita contenido
  // duplicado con el dominio real y que un buscador adopte la URL de pruebas.
  const host = (request.headers.get("host") ?? "").split(":")[0];
  const hostDefinitivo = dominioDefinitivo() ? new URL(ENTIDAD.dominio!).hostname : null;

  if (/\.(vercel\.app|workers\.dev)$/.test(host) && host !== hostDefinitivo) {
    conSesion.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return conSesion;
}

export const config = {
  /**
   * Todo menos las rutas de API, los assets internos de Next y cualquier
   * archivo con extensión (imágenes, fuentes, favicon…). `opengraph-image` no lleva extensión: sin
   * nombrarla, el idioma la mandaba a `/es/opengraph-image` y el enlace compartido salía sin imagen.
   * `auth/callback` vive fuera de `[locale]`: con el idioma delante daba 404 y nadie podía entrar con Google.
   */
  matcher: ["/((?!api|auth/callback|_next|_vercel|opengraph-image|.*\\..*).*)"],
};
