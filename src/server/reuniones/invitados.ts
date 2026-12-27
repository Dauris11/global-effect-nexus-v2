import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";
import type { PoolClient } from "pg";

import { usuarioVerificado, type UsuarioSesion } from "@/lib/auth";
import { consultar, consultarUna, enTransaccion } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import { permitirFrecuencia } from "@/lib/frecuencia";
import type { EstadoInvitado, PersonaEnEspera } from "@/lib/reuniones";
import { borrarIdentidad, crearIdentidad } from "@/lib/supabase/admin";
import { programarDespachoPush } from "@/server/push/despacho";

import { puedeEntrar, reunionDeSala, salaAbierta, type ReunionSala } from "./sala";
import { cerrarSesion } from "./sfu";

/**
 * El enlace compartido y la sala de espera (0223).
 *
 * El enlace no abre nada por sí solo: quien lo tiene PIDE entrar y alguien de la reunión lo admite. Con cuenta del
 * portal, admitirlo es convocarlo, y desde ahí valen las puertas de siempre. Sin cuenta es un invitado: su navegador
 * guarda un secreto en una cookie HttpOnly y la base solo el hash.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[\w-]{24,64}$/;
const MAXIMO_EN_ESPERA = 20;
/** `undefined_column` de Postgres. */
const COLUMNA_INEXISTENTE = "42703";

const huella = (texto: string) => createHash("sha256").update(texto).digest("hex");
const nombreCookie = (reunionId: string) => `ge_sala_${reunionId}`;
const correoTemporal = (invitadoId: string) => `invitado-${invitadoId}@sala.invalid`;
/** No se guarda: se deriva de la clave del servidor cada vez que hace falta un pase nuevo. */
const claveTemporal = (invitadoId: string) => `${createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update(`sala-invitado:${invitadoId}`).digest("base64url")}aA1!`;

export type ReunionEnlace = Pick<ReunionSala, "id" | "titulo" | "tipo" | "plataforma" | "estado" | "fecha" | "hora_inicio" | "hora_fin" | "organizador_nombre" | "organizador_usuario_id">;

/** El enlace vive mientras la reunión pueda ocurrir: ni cancelada, ni terminada, ni de días pasados. */
export async function reunionPorEnlace(token: string): Promise<ReunionEnlace | null> {
  if (!TOKEN.test(token)) return null;

  return consultarUna<ReunionEnlace>(
    `SELECT r.id, r.titulo, r.tipo, r.plataforma, r.estado, to_char(r.fecha, 'YYYY-MM-DD') AS fecha,
            to_char(r.hora_inicio, 'HH24:MI') AS hora_inicio, to_char(r.hora_fin, 'HH24:MI') AS hora_fin,
            u.nombre AS organizador_nombre, r.organizador_usuario_id
       FROM reunion r JOIN usuario u ON u.id = r.organizador_usuario_id
      WHERE r.enlace_token = $1 AND r.plataforma = 'nativa' AND r.estado NOT IN ('cancelada', 'realizada')
        AND r.fecha >= ${SQL_HOY_RD} - 1`,
    [token],
  );
}

/** Lo secreto del enlace; se crea la primera vez que alguien lo comparte. */
export async function tokenDeEnlace(reunionId: string, cliente?: PoolClient): Promise<string | null> {
  // Con `cliente` va en su transacción: fuera de ella la reunión recién creada todavía no existe.
  const filas = await (cliente ? async (sql: string, valores: unknown[]) => (await cliente.query<{ enlace_token: string }>(sql, valores)).rows : consultar<{ enlace_token: string }>)(
    `UPDATE reunion SET enlace_token = coalesce(enlace_token, $2)
      WHERE id = $1 AND plataforma = 'nativa' AND estado NOT IN ('cancelada', 'realizada') RETURNING enlace_token`,
    [reunionId, randomBytes(24).toString("base64url")],
  );

  return filas[0]?.enlace_token ?? null;
}

export type InvitadoSala = { id: string; nombre: string; estado: EstadoInvitado };

/** El invitado sin cuenta que hay detrás de la cookie de este navegador para ESTA reunión. */
export async function invitadoDeCookie(reunionId: string): Promise<InvitadoSala | null> {
  if (!UUID.test(reunionId)) return null;
  const [id = "", secreto = ""] = ((await cookies()).get(nombreCookie(reunionId))?.value ?? "").split(".");

  if (!UUID.test(id) || !secreto) return null;
  const fila = await consultarUna<InvitadoSala & { secreto_hash: string }>(
    "SELECT id, nombre, estado, secreto_hash FROM reunion_invitado WHERE id = $1 AND reunion_id = $2 AND secreto_hash IS NOT NULL",
    [id, reunionId],
  );

  if (!fila) return null;
  const guardada = Buffer.from(fila.secreto_hash);
  const dada = Buffer.from(huella(secreto));

  return guardada.length === dada.length && timingSafeEqual(guardada, dada) ? { id: fila.id, nombre: fila.nombre, estado: fila.estado } : null;
}

export type QuienEnSala = { tipo: "usuario"; usuario: UsuarioSesion; reunion: ReunionSala } | { tipo: "invitado"; invitado: InvitadoSala; reunionId: string };

/**
 * La puerta de las rutas de la sala: una cuenta que puede entrar a esa reunión, o un invitado ya admitido mientras no
 * haya terminado. `null` = fuera. `aunqueCerrada`: solo para anotar la salida, que llega justo después de terminar. Primero la cuenta: quien tiene sesión y está convocado nunca pasa por invitado.
 */
export async function quienEstaEnSala(reunionId: string, aunqueCerrada = false): Promise<QuienEnSala | null> {
  if (!UUID.test(reunionId)) return null;
  const usuario = await usuarioVerificado();

  if (usuario) {
    const reunion = await reunionDeSala(reunionId, usuario);

    if (reunion && (salaAbierta(reunion) || (aunqueCerrada && reunion.plataforma === "nativa" && reunion.estado !== "cancelada")) && (await puedeEntrar(reunionId, usuario.id))) return { tipo: "usuario", usuario, reunion };
  }
  const invitado = await invitadoDeCookie(reunionId);

  if (invitado?.estado !== "admitido") return null;
  const viva = await consultarUna(
    "SELECT 1 FROM reunion WHERE id = $1 AND plataforma = 'nativa' AND (CASE WHEN tipo = 'clase' THEN estado = 'en_curso' ELSE estado NOT IN ('cancelada', 'realizada') END OR ($2::boolean AND estado = 'realizada'))",
    [reunionId, aunqueCerrada],
  );

  return viva ? { tipo: "invitado", invitado, reunionId } : null;
}

export type RespuestaPedir = { estado: EstadoInvitado | "convocado" } | { error: "nombre" | "llena" | "error" };

/** Pedir entrar. Con cuenta va su nombre del portal; sin cuenta, el que escriba. */
export async function pedirEntrada(reunion: ReunionEnlace, usuario: UsuarioSesion | null, nombreDado: string): Promise<RespuestaPedir> {
  if (usuario && (await puedeEntrar(reunion.id, usuario.id))) return { estado: "convocado" };
  // Letras, números y puntuación de nombres: ni saltos de línea ni caracteres invisibles que se hagan pasar por otra cosa.
  const nombre = (usuario?.nombre ?? nombreDado).normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .,'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);

  if (nombre.length < 2) return { error: "nombre" };
  const previo = usuario ? null : await invitadoDeCookie(reunion.id);

  if (previo && (previo.estado === "admitido" || previo.estado === "espera")) {
    await consultar("UPDATE reunion_invitado SET visto_en = now() WHERE id = $1", [previo.id]);

    return { estado: previo.estado };
  }
  const secreto = usuario ? null : randomBytes(24).toString("base64url");
  const fila = await enTransaccion(async (cliente) => {
    // Un candado por reunión: dos peticiones a la vez no se saltan el tope ni duplican a la misma persona.
    await cliente.query("SELECT pg_advisory_xact_lock(hashtextextended('sala-espera:' || $1, 0))", [reunion.id]);
    if (usuario) {
      const { rows } = await cliente.query<{ id: string }>("UPDATE reunion_invitado SET visto_en = now() WHERE reunion_id = $1 AND usuario_id = $2 AND estado = 'espera' RETURNING id", [reunion.id, usuario.id]);

      if (rows[0]) return rows[0];
    }
    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO reunion_invitado (reunion_id, nombre, usuario_id, secreto_hash)
       SELECT $1, $2, $3, $4
        WHERE (SELECT count(*) FROM reunion_invitado WHERE reunion_id = $1 AND estado = 'espera' AND visto_en > now() - interval '30 seconds') < $5
       RETURNING id`,
      [reunion.id, nombre, usuario?.id ?? null, secreto && huella(secreto), MAXIMO_EN_ESPERA],
    );

    return rows[0] ?? null;
  });

  if (!fila) return { error: "llena" };
  if (secreto) {
    (await cookies()).set(nombreCookie(reunion.id), `${fila.id}.${secreto}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 12 * 60 * 60 });
  }
  await avisarQueEsperan(reunion, nombre);

  return { estado: "espera" };
}

/** Si nadie de los que admiten está dentro, a quien organiza le llega al teléfono. Como mucho una vez cada 5 minutos. */
async function avisarQueEsperan(reunion: ReunionEnlace, nombre: string): Promise<void> {
  const atendida = await consultarUna(
    `SELECT 1 FROM reunion_entrada en JOIN usuario u ON u.id = en.usuario_id JOIN rol ro ON ro.id = u.rol_id
      WHERE en.reunion_id = $1 AND en.salio_en IS NULL AND en.ultimo_latido > now() - interval '90 seconds'
        AND (u.id = $2 OR ($3::text <> 'clase' AND ro.nombre <> 'estudiante')) LIMIT 1`,
    [reunion.id, reunion.organizador_usuario_id, reunion.tipo],
  );

  if (atendida || !(await permitirFrecuencia(`sala-espera-aviso:${reunion.id}`, 1, 5 * 60_000))) return;
  await consultar("INSERT INTO notificacion (usuario_id, titulo, mensaje, tipo, enlace) VALUES ($1, $2, $3, 'reunion', $4)", [
    reunion.organizador_usuario_id,
    "Esperan que los admitas",
    `${nombre} quiere entrar a «${reunion.titulo}».`,
    `/calendario/reuniones/sala/${reunion.id}`,
  ]);
  programarDespachoPush();
}

/** Lo que pregunta la pantalla de espera cada pocos segundos; de paso deja constancia de que sigue ahí. */
export async function estadoDeEspera(reunionId: string, usuario: UsuarioSesion | null): Promise<EstadoInvitado | "convocado" | null> {
  if (usuario) {
    if (await puedeEntrar(reunionId, usuario.id)) return "convocado";
    const fila = await consultarUna<{ id: string; estado: EstadoInvitado }>("SELECT id, estado FROM reunion_invitado WHERE reunion_id = $1 AND usuario_id = $2 ORDER BY pedido_en DESC LIMIT 1", [reunionId, usuario.id]);

    if (fila?.estado === "espera") await consultar("UPDATE reunion_invitado SET visto_en = now() WHERE id = $1", [fila.id]);

    return fila?.estado ?? null;
  }
  const invitado = await invitadoDeCookie(reunionId);

  if (invitado?.estado === "espera") await consultar("UPDATE reunion_invitado SET visto_en = now() WHERE id = $1", [invitado.id]);

  return invitado?.estado ?? null;
}

export async function enEspera(reunionId: string): Promise<PersonaEnEspera[]> {
  return consultar<PersonaEnEspera>(
    `SELECT id, nombre, usuario_id IS NOT NULL AS con_cuenta FROM reunion_invitado
      WHERE reunion_id = $1 AND estado = 'espera' AND visto_en > now() - interval '30 seconds' ORDER BY pedido_en LIMIT 50`,
    [reunionId],
  );
}

/** Admitir: con cuenta, queda convocado; sin cuenta, se le crea la identidad temporal que exige el canal. */
export async function admitir(reunionId: string, invitadoId: string, quien: string): Promise<boolean> {
  const fila = await consultarUna<{ id: string; nombre: string; usuario_id: string | null }>(
    "SELECT id, nombre, usuario_id FROM reunion_invitado WHERE id::text = $1 AND reunion_id = $2 AND estado = 'espera'",
    [invitadoId, reunionId],
  );

  if (!fila) return false;
  let identidad: string | null = null;

  if (!fila.usuario_id) {
    const r = await crearIdentidad(correoTemporal(fila.id), fila.nombre, claveTemporal(fila.id));

    if (!r.ok) return false;
    identidad = r.id;
  }
  const hecho = await enTransaccion(async (cliente) => {
    const { rowCount } = await cliente.query(
      "UPDATE reunion_invitado SET estado = 'admitido', auth_user_id = $2, atendido_por = $3, atendido_en = now() WHERE id = $1 AND estado = 'espera'",
      [fila.id, identidad, quien],
    );

    if (!rowCount) return false;
    if (fila.usuario_id) {
      // Al estudiante se le convoca por su ficha: así cuenta en la asistencia como los demás.
      await cliente.query(
        `INSERT INTO reunion_participante (reunion_id, usuario_id, estudiante_id, rol_en_reunion, asistencia)
         SELECT $1, CASE WHEN e.id IS NULL THEN $2::uuid END, e.id, 'invitado', 'pendiente'
           FROM (SELECT 1) uno LEFT JOIN estudiante e ON e.usuario_id = $2
         ON CONFLICT DO NOTHING`,
        [reunionId, fila.usuario_id],
      );
    }

    return true;
  });

  if (!hecho && identidad) await borrarIdentidad(identidad);

  return hecho;
}

/**
 * Apunta la sesión de video de un invitado, para poder cerrarla si lo sacan. `false`: ya no está admitido. Mientras la
 * base no tenga la columna no hay dónde apuntarla, y eso no lo deja fuera de la llamada.
 */
export async function anotarSesion(invitadoId: string, sesion: string): Promise<boolean> {
  try {
    return Boolean(await consultarUna("UPDATE reunion_invitado SET sfu_sesiones = array_append(sfu_sesiones, $2) WHERE id = $1 AND estado = 'admitido' RETURNING id", [invitadoId, sesion]));
  } catch (error) {
    if ((error as { code?: string }).code === COLUMNA_INEXISTENTE) return true;
    throw error;
  }
}

/** Rechazar a quien espera, o sacar a un invitado que ya estaba dentro: pierde el canal y se le corta el video. */
export async function despedir(reunionId: string, invitadoId: string, quien: string): Promise<boolean> {
  // Por `to_jsonb`: sin la columna sale `null` en vez de fallar.
  const fila = await consultarUna<{ auth_user_id: string | null; sesiones: string[] | null }>(
    `UPDATE reunion_invitado i SET estado = CASE WHEN estado = 'espera' THEN 'rechazado' ELSE 'retirado' END,
            atendido_por = $3, atendido_en = now(), salio_en = CASE WHEN entro_en IS NOT NULL THEN now() END
      WHERE id::text = $1 AND reunion_id = $2 AND (estado = 'espera' OR (estado = 'admitido' AND usuario_id IS NULL)) RETURNING auth_user_id, to_jsonb(i)->'sfu_sesiones' AS sesiones`,
    [invitadoId, reunionId, quien],
  );

  await Promise.all((fila?.sesiones ?? []).map((s) => cerrarSesion(s).catch((error) => console.error("[sala] video del invitado", error))));
  if (fila?.auth_user_id && (await borrarIdentidad(fila.auth_user_id))) await consultar("UPDATE reunion_invitado SET auth_user_id = NULL WHERE auth_user_id = $1", [fila.auth_user_id]);

  return Boolean(fila);
}

/** Pase del invitado para el canal de la sala (dura una hora; su navegador pide otro antes de que venza). */
export async function paseDeCanal(invitadoId: string): Promise<{ pase: string; segundos: number } | null> {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({ email: correoTemporal(invitadoId), password: claveTemporal(invitadoId) }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const datos = r?.ok ? ((await r.json()) as { access_token?: string; expires_in?: number }) : null;

  if (!datos?.access_token) {
    console.error("[sala] sin pase para el invitado", r?.status);

    return null;
  }

  return { pase: datos.access_token, segundos: datos.expires_in ?? 3600 };
}

export type InvitadoDelActa = { nombre: string; entro: string | null; salio: string | null; minutos: number };

/** Los invitados sin cuenta que llegaron a entrar: no están convocados, así que no salen en la lista de asistencia. */
export async function invitadosDeReunion(reunionId: string): Promise<InvitadoDelActa[]> {
  return consultar<InvitadoDelActa>(
    `SELECT nombre, to_char(entro_en AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS entro,
            to_char(coalesce(salio_en, ultimo_latido) AT TIME ZONE 'America/Santo_Domingo', 'HH24:MI') AS salio,
            round(extract(epoch FROM coalesce(salio_en, ultimo_latido) - entro_en) / 60)::int AS minutos
       FROM reunion_invitado WHERE reunion_id = $1 AND usuario_id IS NULL AND entro_en IS NOT NULL ORDER BY entro_en`,
    [reunionId],
  );
}

/** Borra las identidades temporales: las de esta reunión al terminar, o (cron) las de toda reunión ya pasada. */
export async function soltarInvitados(reunionId?: string): Promise<void> {
  const filas = await consultar<{ id: string; auth_user_id: string }>(
    `SELECT i.id, i.auth_user_id FROM reunion_invitado i JOIN reunion r ON r.id = i.reunion_id
      WHERE i.auth_user_id IS NOT NULL
        AND CASE WHEN $1::uuid IS NULL THEN r.estado IN ('realizada', 'cancelada') OR r.fecha < ${SQL_HOY_RD} - 1 ELSE r.id = $1 END LIMIT 300`,
    [reunionId ?? null],
  );

  for (const f of filas) {
    if (await borrarIdentidad(f.auth_user_id)) await consultar("UPDATE reunion_invitado SET auth_user_id = NULL WHERE id = $1", [f.id]);
  }
}
