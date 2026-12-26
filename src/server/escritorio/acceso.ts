import type { UsuarioSesion } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { consultarUna } from "@/lib/db";
import { usuarioTienePermiso } from "@/lib/rbac";

/**
 * Quién puede hablar con la app de escritorio. La sesión es la misma del portal (la app lo lleva dentro), así que no hay
 * otra clave que guardar ni que robar; aquí se añade el equipo, que se puede retirar sin tocar la cuenta.
 */

export type ErrorAcceso = "sin_sesion" | "ver_como" | "sin_permiso" | "equipo_invalido" | "equipo_retirado";

const ESTADO: Record<ErrorAcceso, number> = { sin_sesion: 401, ver_como: 409, sin_permiso: 403, equipo_invalido: 400, equipo_retirado: 403 };

/** `usuario` ya viene de `usuarioVerificado()` (sesión y segundo paso). */
export async function accesoEscritorio(usuario: UsuarioSesion | null, cabeceras: Headers): Promise<{ usuario: UsuarioSesion; dispositivoId: string } | { error: ErrorAcceso }> {
  if (!usuario) return { error: "sin_sesion" };
  // Suplantando, lo guardado en el equipo y lo registrado quedarían a nombre de otra persona.
  if (usuario.id !== usuario.realId || usuario.rol !== usuario.rolReal) return { error: "ver_como" };
  if (!usuarioTienePermiso(usuario, "contabilidad.leer")) return { error: "sin_permiso" };

  // Cabecera propia: un formulario de otra página no la puede mandar, así que también frena peticiones ajenas.
  const dispositivoId = cabeceras.get("x-equipo") ?? "";
  if (!esUuid(dispositivoId)) return { error: "equipo_invalido" };

  let nombre = "Equipo";
  try {
    nombre = decodeURIComponent(cabeceras.get("x-equipo-nombre") ?? "").trim().slice(0, 80) || nombre;
  } catch {
    // Un nombre mal codificado no es motivo para dejar a nadie sin sincronizar.
  }

  const equipo = await consultarUna<{ retirado: boolean }>(
    `INSERT INTO dispositivo_escritorio (id, usuario_id, nombre, version) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id, usuario_id) DO UPDATE SET ultima_conexion = now(), nombre = EXCLUDED.nombre, version = EXCLUDED.version
     RETURNING revocado_en IS NOT NULL AS retirado`,
    [dispositivoId, usuario.id, nombre, (cabeceras.get("x-equipo-version") ?? "").slice(0, 20) || null],
  );
  return equipo?.retirado ? { error: "equipo_retirado" } : { usuario, dispositivoId };
}

export const respuestaDeAcceso = (error: ErrorAcceso): Response =>
  Response.json({ error }, { status: ESTADO[error], headers: { "Cache-Control": "no-store" } });
