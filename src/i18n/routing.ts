import { defineRouting } from "next-intl/routing";

/**
 * Dónde queda el idioma elegido. Con caducidad: sin ella la cookie muere al cerrar el navegador y, si este está en
 * inglés, el portal volvía a inglés al día siguiente aunque la persona hubiera elegido español.
 */
export const COOKIE_IDIOMA = { name: "NEXT_LOCALE", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", path: "/" } as const;

/**
 * Idiomas del sistema. La restricción `usuario_idioma_check` de la migración
 * 0017 solo admite 'es' y 'en'; si aquí se añade otro, hay que ampliarla antes.
 *
 * `localePrefix: "as-needed"` deja el español sin prefijo, así la landing
 * pública vive en `/` y el inglés en `/en`.
 */
export const routing = defineRouting({
  locales: ["es", "en"],
  defaultLocale: "es",
  localePrefix: "as-needed",
  localeCookie: COOKIE_IDIOMA,
});

export type Locale = (typeof routing.locales)[number];
