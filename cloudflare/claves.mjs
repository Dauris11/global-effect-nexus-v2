/** Claves de `.env.local` que no viajan a Cloudflare: las de Vercel, las de los scripts de administración y las de la base, que allí pone Hyperdrive. */
const FUERA = /^(VERCEL|PG|HYPERDRIVE_ID$|DATABASE_URL$|ADMIN_MAESTRO_|NODE_ENV$)/;

/** @param {Record<string, string | undefined>} todas */
export const clavesDelPortal = (todas) => Object.fromEntries(Object.entries(todas).filter(([nombre, valor]) => valor && !FUERA.test(nombre)));
