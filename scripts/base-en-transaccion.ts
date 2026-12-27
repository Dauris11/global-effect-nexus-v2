// Presta UNA conexión en transacción a todo el código que usa `src/lib/db.ts` y la deshace al terminar: las pruebas
// contra la base compartida no dejan datos ni avisan a nadie. `enTransaccion` se convierte en un punto de guardado.
import { config } from "dotenv";
import type { PoolClient } from "pg";

config({ path: ".env.local" });

export async function enPrueba(trabajo: (una: (sql: string, v?: unknown[]) => Promise<Record<string, never>>) => Promise<void>): Promise<void> {
  const { pool } = await import("../src/lib/db");
  const cliente = await pool.connect();
  const real = globalThis.__poolGlobalEffect!;
  const consulta = cliente.query.bind(cliente) as (sql: string, v?: unknown[]) => Promise<{ rows: Record<string, never>[] }>;
  const PUNTO: Record<string, string> = { BEGIN: "SAVEPOINT prueba", COMMIT: "RELEASE SAVEPOINT prueba", ROLLBACK: "ROLLBACK TO SAVEPOINT prueba" };
  const prestado = { query: (sql: string, v?: unknown[]) => consulta(PUNTO[sql] ?? sql, v), release: () => {} } as unknown as PoolClient;

  try {
    await consulta("BEGIN");
    real.query = consulta as unknown as typeof real.query;
    real.connect = (async () => prestado) as unknown as typeof real.connect;
    await trabajo(async (sql, v = []) => (await consulta(sql, v.length ? v : undefined)).rows?.[0]);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await consulta("ROLLBACK");
    cliente.release();
    await real.end();
  }
}

/** Una migración que aún no está en la base se prueba igual: si la tabla que crea falta, se aplica aquí dentro. */
export async function aplicarMigracion(una: (sql: string, v?: unknown[]) => Promise<Record<string, never>>, archivo = "0243_reunion_mensual_configurable.sql", tabla = "pase_reunion") {
  if ((await una("SELECT to_regclass($1) IS NOT NULL AS esta", [`public.${tabla}`])).esta) return;
  const { readFileSync } = await import("node:fs");

  await una(readFileSync(`db/migrations/${archivo}`, "utf8"));
}

/** Una cuenta con su expediente de becado activo, dentro de la transacción. */
export async function becadoDePrueba(una: (sql: string, v?: unknown[]) => Promise<Record<string, never>>, nombre = "Zzprueba", conCuenta = true) {
  const usuario = conCuenta
    ? (await una("INSERT INTO usuario (email, nombre, rol_id) SELECT 'zz-' || gen_random_uuid() || '@prueba.invalid', $1, id FROM rol WHERE nombre = 'estudiante' RETURNING id", [nombre])).id
    : null;
  const estudiante = (await una("INSERT INTO estudiante (nombre, usuario_id, tipo, estado) VALUES ($1, $2, 'becado', 'activo') RETURNING id", [nombre, usuario])).id;

  return { usuario: usuario as unknown as string, estudiante: estudiante as unknown as string };
}
