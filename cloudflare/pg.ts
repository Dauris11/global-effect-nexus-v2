import { env } from "cloudflare:workers";
// Ruta interna a propósito: `pg` a secas vuelve a este archivo (ver `vite.config.ts`).
import pgReal from "pg/lib/index.js";

/**
 * `Pool` para Cloudflare. Allí una conexión no puede pasar de una petición a otra, así que el grupo de conexiones que
 * `src/lib/db.ts` guarda para siempre no sirve: aquí cada consulta abre la suya y la cierra. Sale barato porque quien
 * mantiene las conexiones abiertas con Supabase es Hyperdrive.
 */
const { Client } = pgReal;

async function abrir() {
  const { HYPERDRIVE } = env as unknown as { HYPERDRIVE: { connectionString: string } };
  const cliente = new Client({ connectionString: HYPERDRIVE.connectionString });

  await cliente.connect();

  return cliente;
}

export class Pool {
  async query(sql: string, valores?: unknown[]) {
    const cliente = await abrir();

    try {
      return await cliente.query(sql, valores);
    } finally {
      await cliente.end();
    }
  }

  async connect() {
    const cliente = await abrir();

    return Object.assign(cliente, { release: () => void cliente.end() });
  }
}
