import { consultar, consultarUna } from "@/lib/db";
import { usuarioTienePermiso, type UsuarioConPermisos } from "@/lib/rbac";

/**
 * Gestión multi-hilo del historial de conversaciones con Elly AI.
 * Toda consulta y mutación exige `(usuario_id, ambito)` para impedir que una
 * cuenta lea o escriba conversaciones de otra persona o de otro ámbito.
 */

export type AmbitoIA = "interno" | "estudiantil";

export type ResumenConversacion = {
  id: string;
  titulo: string;
  actualizadoEl: string;
  totalMensajes: number;
  tokensUsados: number;
};

export type MensajeConversacion = {
  id: string;
  rol: string;
  contenido: string;
  created_at: Date;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function tituloDePregunta(texto: string): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (!limpio) return "Nuevo chat";
  return limpio.length <= 54 ? limpio : `${limpio.slice(0, 51)}...`;
}

export async function listarConversacionesUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  limite = 30,
): Promise<ResumenConversacion[]> {
  const filas = await consultar<{
    id: string;
    titulo: string | null;
    actualizado_el: string;
    total_mensajes: number;
    tokens_usados: string;
  }>(
    `SELECT c.id,
            c.titulo,
            c.updated_at::text AS actualizado_el,
            count(m.id) FILTER (WHERE m.rol <> 'system')::int AS total_mensajes,
            coalesce((
              SELECT sum(u.tokens_entrada + u.tokens_salida)
                FROM ai_uso u
               WHERE u.conversacion_id = c.id AND u.usuario_id = $1
            ), 0)::bigint AS tokens_usados
       FROM conversacion_ia c
       LEFT JOIN mensaje_ia m ON m.conversacion_id = c.id
      WHERE c.usuario_id = $1
        AND c.ambito = $2
      GROUP BY c.id, c.titulo, c.updated_at
      ORDER BY c.updated_at DESC, c.created_at DESC
      LIMIT $3`,
    [usuarioId, ambito, Math.min(Math.max(limite, 1), 100)],
  );

  return filas.map((f) => ({
    id: f.id,
    titulo: f.titulo?.trim() || "Nuevo chat",
    actualizadoEl: f.actualizado_el,
    totalMensajes: f.total_mensajes,
    tokensUsados: Number(f.tokens_usados),
  }));
}

export async function obtenerConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  conversacionId: string | null | undefined,
): Promise<{ id: string; titulo: string } | null> {
  if (!conversacionId || !UUID.test(conversacionId)) return null;

  const fila = await consultarUna<{ id: string; titulo: string | null }>(
    `SELECT id, titulo
       FROM conversacion_ia
      WHERE id = $1 AND usuario_id = $2 AND ambito = $3`,
    [conversacionId, usuarioId, ambito],
  );

  return fila ? { id: fila.id, titulo: fila.titulo?.trim() || "" } : null;
}

export async function ultimaConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
): Promise<string | null> {
  const fila = await consultarUna<{ id: string }>(
    `SELECT id
       FROM conversacion_ia
      WHERE usuario_id = $1 AND ambito = $2
      ORDER BY updated_at DESC, created_at DESC
      LIMIT 1`,
    [usuarioId, ambito],
  );

  return fila?.id ?? null;
}

export async function crearConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  titulo: string,
): Promise<string | null> {
  const creada = await consultarUna<{ id: string }>(
    `INSERT INTO conversacion_ia (usuario_id, ambito, titulo)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [usuarioId, ambito, tituloDePregunta(titulo)],
  );

  return creada?.id ?? null;
}

export async function asegurarConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  conversacionId: string | null | undefined,
  tituloSiNueva: string,
): Promise<{ id: string; titulo: string } | null> {
  const tituloNorm = tituloDePregunta(tituloSiNueva);
  const existente = await obtenerConversacionUsuario(usuarioId, ambito, conversacionId);

  if (existente) {
    const tituloFinal = existente.titulo || tituloNorm;
    await consultarUna(
      `UPDATE conversacion_ia
          SET titulo = coalesce(nullif(btrim(titulo), ''), $2),
              updated_at = now()
        WHERE id = $1 RETURNING id`,
      [existente.id, tituloFinal],
    );

    return { id: existente.id, titulo: tituloFinal };
  }

  const id = await crearConversacionDeUsuario(usuarioId, ambito, tituloNorm);
  return id ? { id, titulo: tituloNorm } : null;
}

async function crearConversacionDeUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  titulo: string,
): Promise<string | null> {
  return crearConversacionUsuario(usuarioId, ambito, titulo);
}

export async function mensajesDeConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  conversacionId: string,
  limite = 40,
): Promise<MensajeConversacion[]> {
  if (!UUID.test(conversacionId)) return [];

  const filas = await consultar<MensajeConversacion>(
    `SELECT m.id, m.rol, m.contenido, m.created_at
       FROM mensaje_ia m
       JOIN conversacion_ia c ON c.id = m.conversacion_id
      WHERE m.conversacion_id = $1
        AND c.usuario_id = $2
        AND c.ambito = $3
        AND m.rol <> 'system'
      ORDER BY m.created_at DESC
      LIMIT $4`,
    [conversacionId, usuarioId, ambito, limite],
  );

  return filas.reverse();
}

export async function guardarMensajeEnConversacion(
  conversacionId: string,
  rol: "user" | "assistant",
  contenido: string,
  tokens: number | null = null,
): Promise<void> {
  await consultarUna<{ id: string }>(
    `INSERT INTO mensaje_ia (conversacion_id, rol, contenido, tokens)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [conversacionId, rol, contenido, tokens],
  );
  await consultarUna(
    `UPDATE conversacion_ia SET updated_at = now() WHERE id = $1 RETURNING id`,
    [conversacionId],
  ).catch(() => null);
}

export async function renombrarConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  conversacionId: string,
  titulo: string,
): Promise<boolean> {
  if (!UUID.test(conversacionId)) return false;

  const limpia = titulo.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!limpia) return false;

  const fila = await consultarUna<{ id: string }>(
    `UPDATE conversacion_ia
        SET titulo = $4, updated_at = now()
      WHERE id = $1 AND usuario_id = $2 AND ambito = $3
      RETURNING id`,
    [conversacionId, usuarioId, ambito, limpia],
  );

  return Boolean(fila);
}

export async function eliminarConversacionUsuario(
  usuarioId: string,
  ambito: AmbitoIA,
  conversacionId: string,
): Promise<boolean> {
  if (!UUID.test(conversacionId)) return false;

  const fila = await consultarUna<{ id: string }>(
    `DELETE FROM conversacion_ia
      WHERE id = $1 AND usuario_id = $2 AND ambito = $3
      RETURNING id`,
    [conversacionId, usuarioId, ambito],
  );

  return Boolean(fila);
}

/**
 * Los mensajes que se le reenvían al modelo como contexto. Una conversación que tuvo la persona cuando llevaba la
 * contabilidad puede citar cifras: si ya no la lleva, la sigue viendo en su pantalla, pero no vuelve al modelo. El rol
 * de entonces está en `ai_uso`.
 */
export async function historialParaModelo(
  usuario: UsuarioConPermisos & { id: string },
  ambito: AmbitoIA,
  conversacionId: string,
  limite = 15,
): Promise<MensajeConversacion[]> {
  if (!UUID.test(conversacionId)) return [];

  if (
    !usuarioTienePermiso(usuario, "contabilidad.leer") &&
    (await consultarUna(`SELECT 1 FROM ai_uso WHERE conversacion_id = $1 AND usuario_id = $2 AND rol IN ('contabilidad', 'owner') LIMIT 1`, [conversacionId, usuario.id]))
  ) {
    return [];
  }

  return mensajesDeConversacionUsuario(usuario.id, ambito, conversacionId, limite);
}
