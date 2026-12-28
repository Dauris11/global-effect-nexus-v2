import { Pool, type QueryResultRow } from "pg";

/**
 * Acceso a PostgreSQL (Supabase) desde el servidor.
 *
 * La conexión va por Supavisor en modo sesión: Supabase retiró el acceso
 * directo a `db.<ref>.supabase.co:5432` en este proyecto (ver `.env.local`).
 *
 * En desarrollo el pool se guarda en `globalThis` porque el hot reload
 * reevalúa los módulos y, sin esa caché, cada recarga abriría un pool nuevo
 * hasta agotar las conexiones del pooler.
 */

declare global {
  // `var` y no `let`: una declaración global solo se engancha a `globalThis`
  // con `var`. La regla `no-var` no está activa aquí, así que el
  // `eslint-disable` que había sobraba y ESLint lo avisaba.
  var __poolGlobalEffect: Pool | undefined;
}

function crearPool(): Pool {
  let connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "Falta DATABASE_URL. Copia .env.example a .env.local y rellena la conexión de Supabase.",
    );
  }

  // En producción / Vercel Serverless, si apunta al pooler de Supabase en puerto 5432 (session mode),
  // se conmuta a puerto 6543 (transaction mode) para evitar el error fatal EMAXCONNSESSION (tope de 15 clientes).
  const esServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NODE_ENV === "production");
  if (esServerless && connectionString.includes("pooler.supabase.com:5432")) {
    connectionString = connectionString.replace(":5432", ":6543");
  }

  return new Pool({
    connectionString,
    // Supavisor exige TLS y firma con la CA propia de Supabase, que Node no conoce. Con esa CA en `DATABASE_CA` (el texto
    // del certificado, del panel de Supabase) se verifica la cadena; sin ella la conexión va cifrada pero sin verificar.
    ssl: connectionString.includes("localhost")
      ? undefined
      : process.env.DATABASE_CA
        ? { ca: process.env.DATABASE_CA.replace(/\\n/g, "\n"), rejectUnauthorized: true }
        : { rejectUnauthorized: false },
    // Medición del 20 dic 2026: un `/inicio` lanza 15–20 consultas entre layout y página; con 2 conexiones se
    // encolaban, y cerrarlas a los 5 s obligaba a abrir TLS de nuevo en casi cada clic. En modo transacción
    // (6543) Supavisor reparte las conexiones reales, así que unas pocas más por instancia no agotan nada.
    max: esServerless ? 6 : 10,
    idleTimeoutMillis: esServerless ? 20_000 : 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

function obtenerPool(): Pool {
  if (!globalThis.__poolGlobalEffect) {
    globalThis.__poolGlobalEffect = crearPool();
  }
  return globalThis.__poolGlobalEffect;
}

export const pool: Pool = new Proxy({} as Pool, {
  get(_objetivo, propiedad) {
    const instancia = obtenerPool();
    const valor = Reflect.get(instancia, propiedad, instancia);
    return typeof valor === "function" ? valor.bind(instancia) : valor;
  },
});

/**
 * Lanza una consulta parametrizada y devuelve las filas.
 *
 * Siempre con `$1, $2…`: interpolar valores en el SQL abriría la puerta a
 * inyección. `T` describe la forma de la fila y no se valida en tiempo de
 * ejecución, así que debe coincidir con lo que el SELECT realmente pide.
 */
export async function consultar<T extends QueryResultRow>(
  sql: string,
  valores: readonly unknown[] = [],
): Promise<T[]> {
  // `DB_TIMING=1` imprime cada consulta con su duración: es como se mide qué
  // pantalla se va en la base y cuál en otra cosa. Apagado, no cuesta nada.
  const inicio = process.env.DB_TIMING ? performance.now() : 0;
  const resultado = await pool.query<T>(sql, valores as unknown[]);

  if (process.env.DB_TIMING) {
    console.log(
      `[db] ${(performance.now() - inicio).toFixed(0).padStart(4)} ms · ${resultado.rowCount ?? 0} filas · ${sql.replace(/\s+/g, " ").trim().slice(0, 110)}`,
    );
  }

  return resultado.rows;
}

/** Igual que `consultar`, para cuando se espera una fila o ninguna. */
export async function consultarUna<T extends QueryResultRow>(
  sql: string,
  valores: readonly unknown[] = [],
): Promise<T | null> {
  const filas = await consultar<T>(sql, valores);
  return filas[0] ?? null;
}

/**
 * Ejecuta varias sentencias en una transacción sobre la misma conexión.
 * Si el callback lanza, se hace ROLLBACK y el error se propaga.
 */
export async function enTransaccion<T>(
  trabajo: (cliente: import("pg").PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");
    const resultado = await trabajo(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}

/**
 * Contexto de red que se adjunta a cada transacción contable.
 * El disparador de bitácora lo lee con current_setting().
 */
export type ContextoTransaccion = {
  /** UUID del usuario en public.usuario (no el auth_user_id de Supabase). */
  usuarioId: string;
  ip?: string;
  agente?: string;
  sesionId?: string;
};

/**
 * Como `enTransaccion`, pero fija el contexto del usuario antes del trabajo.
 *
 * Por qué existe esta función:
 *   El módulo de contabilidad exige que toda escritura lleve identidad:
 *   el disparador de bitácora (0033) lee `app.usuario_id` con
 *   `current_setting` y aborta si no existe. `enTransaccion` no fija ese
 *   valor, por eso contabilidad DEBE usar `enTransaccionComo`. Si alguien
 *   llama `enTransaccion` contra una tabla de `contabilidad.*`, el disparador
 *   rechazará la operación —ese es el comportamiento buscado—.
 *
 *   `is_local = true` en `set_config` limita el valor a la transacción actual:
 *   cuando termina el COMMIT/ROLLBACK, Postgres descarta los valores, sin
 *   riesgo de que un pool recicle la conexión con el usuario anterior.
 */
export async function enTransaccionComo<T>(
  contexto: ContextoTransaccion,
  trabajo: (cliente: import("pg").PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    await fijarContexto(cliente, contexto);

    const resultado = await trabajo(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}

/**
 * Fija el contexto de la bitácora en una transacción YA abierta.
 *
 * Para el caso en que otro módulo, dentro de su propia transacción, tiene
 * que escribir en `contabilidad.*`: la aprobación de una solicitud de gasto
 * crea su cuenta por pagar en la misma transacción que cambia el estado de
 * la solicitud, y no puede abrir otra. `is_local = true`: el valor muere con
 * la transacción.
 */
export async function fijarContexto(
  cliente: import("pg").PoolClient,
  contexto: ContextoTransaccion,
): Promise<void> {
  await cliente.query(
    `SELECT set_config('app.usuario_id', $1, true),
            set_config('app.ip',         $2, true),
            set_config('app.agente',     $3, true),
            set_config('app.sesion',     $4, true)`,
    [contexto.usuarioId, contexto.ip ?? "", contexto.agente ?? "", contexto.sesionId ?? ""],
  );
}
