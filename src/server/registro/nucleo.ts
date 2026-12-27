import { formularioDePlano } from "@/lib/expediente-papel";
import { ESTADOS_CON_CUENTA } from "@/lib/expedientes";
import type { DatosRegistro } from "@/lib/registro-grupo";
import { insertarExpediente } from "@/server/expedientes/alta";
import type { ClienteSql } from "@/server/expedientes/cuenta-estudiante";

/** Registro por grupo (0245): lo que se escribe, dentro de la transacción de quien llama y sin mirar la sesión. */

export type Identidad = { id: string; email: string };

/**
 * Guarda (o corrige) la solicitud de una cuenta de Google. Mientras está pendiente la persona puede corregirla; una
 * rechazada vuelve a la cola con los datos nuevos. Una aprobada no se toca desde fuera.
 */
export async function guardarSolicitud(cliente: ClienteSql, grupo: number, quien: Identidad, { nombre, cedula }: DatosRegistro): Promise<boolean> {
  const { rows } = await cliente.query(
    `INSERT INTO registro_solicitud (grupo, auth_user_id, email, nombre, cedula)
     SELECT $1, $2, $3, $4, $5 WHERE NOT EXISTS (SELECT 1 FROM usuario WHERE auth_user_id = $2)
     ON CONFLICT (auth_user_id) DO UPDATE
       SET grupo = excluded.grupo, email = excluded.email, nombre = excluded.nombre, cedula = excluded.cedula,
           estado = 'pendiente', resuelta_por = NULL, resuelta_en = NULL
     WHERE registro_solicitud.estado <> 'aprobada'
     RETURNING id`,
    [grupo, quien.id, quien.email, nombre, cedula],
  );

  return rows.length > 0;
}

/** Qué pasa con el expediente: el suyo, uno nuevo e incompleto, o ninguno por ahora. */
export type Destino = { tipo: "existente"; estudianteId: string; cedulaDistinta: boolean } | { tipo: "nuevo" } | { tipo: "ninguno" };

export type ResultadoAprobar =
  | "ok"
  /** Otra persona la resolvió antes, o ya tiene su expediente. */
  | "cambio"
  | "correo_en_uso"
  | "no_disponible"
  | "cedula_distinta"
  | "cedula_repetida";

/**
 * Da acceso y ata el expediente, todo o nada. Vale también para quien ya se aprobó sin expediente: ahí la cuenta existe y
 * solo falta el vínculo.
 */
export async function resolverAprobacion(cliente: ClienteSql, solicitudId: string, destino: Destino, porId: string): Promise<{ estado: ResultadoAprobar; usuarioId?: string; estudianteId?: string }> {
  // El mismo turno que confirmar un expediente en papel: los dos miran la cédula antes de crear.
  await cliente.query(`SELECT pg_advisory_xact_lock(hashtext('expediente-en-papel'))`);
  const { rows } = await cliente.query(
    `SELECT s.*, s.email::text AS correo, l.situacion::text AS situacion
       FROM registro_solicitud s LEFT JOIN registro_enlace l ON l.grupo = s.grupo WHERE s.id = $1 FOR UPDATE OF s`,
    [solicitudId],
  );
  const s = rows[0] as { grupo: number; auth_user_id: string; correo: string; nombre: string; cedula: string; estado: string; usuario_id: string | null; situacion: string | null } | undefined;

  if (!s || s.estado === "rechazada" || (s.estado === "aprobada" && (destino.tipo === "ninguno" || !s.usuario_id))) return { estado: "cambio" };
  if (s.usuario_id && (await cliente.query(`SELECT 1 FROM estudiante WHERE usuario_id = $1`, [s.usuario_id])).rows[0]) return { estado: "cambio" };

  // Primero se comprueba el expediente: si no se puede, la cuenta tampoco se crea.
  if (destino.tipo === "existente") {
    const e = (
      await cliente.query(
        `SELECT cedula, regexp_replace(upper(coalesce(cedula, '')), '[^A-Z0-9]', '', 'g') = regexp_replace($2, '[^A-Z0-9]', '', 'g') AS misma
           FROM estudiante WHERE id = $1 AND tipo = 'becado' AND usuario_id IS NULL AND estado::text = ANY($3) FOR UPDATE`,
        [destino.estudianteId, s.cedula, [...ESTADOS_CON_CUENTA]],
      )
    ).rows[0] as { cedula: string | null; misma: boolean } | undefined;

    if (!e) return { estado: "no_disponible" };
    if (e.cedula && !e.misma && !destino.cedulaDistinta) return { estado: "cedula_distinta" };
  }
  if (destino.tipo === "nuevo") {
    const repetida = await cliente.query(
      `SELECT 1 FROM estudiante WHERE regexp_replace(upper(coalesce(cedula, '')), '[^A-Z0-9]', '', 'g') = regexp_replace($1, '[^A-Z0-9]', '', 'g')`,
      [s.cedula],
    );

    if (repetida.rows[0]) return { estado: "cedula_repetida" };
  }

  let usuarioId = s.usuario_id;

  if (!usuarioId) {
    const creada = await cliente.query(
      `INSERT INTO usuario (email, nombre, idioma, activo, rol_id, auth_user_id)
       VALUES ($1, $2, 'es', TRUE, (SELECT id FROM rol WHERE nombre = 'estudiante'), $3)
       ON CONFLICT DO NOTHING RETURNING id`,
      [s.correo, s.nombre, s.auth_user_id],
    );

    usuarioId = (creada.rows[0]?.id as string | undefined) ?? null;
    if (!usuarioId) return { estado: "correo_en_uso" };
  }

  let estudianteId: string | undefined;

  if (destino.tipo === "existente") {
    estudianteId = destino.estudianteId;
    // Lo que el expediente ya decía manda; la solicitud solo llena lo que faltaba. Una cédula que ya es de otro no se copia.
    await cliente.query(
      `UPDATE estudiante e SET usuario_id = $2, email = coalesce(e.email, $3), grupo = coalesce(e.grupo, $4),
              cedula = coalesce(e.cedula, CASE WHEN NOT EXISTS (SELECT 1 FROM estudiante o WHERE o.cedula = $5) THEN $5 END)
        WHERE e.id = $1`,
      [estudianteId, usuarioId, s.correo, s.grupo, s.cedula],
    );
  } else if (destino.tipo === "nuevo") {
    const situacion = s.situacion ?? "academia_liderazgo";
    const datos = formularioDePlano({ nombre: s.nombre, cedula: s.cedula, email: s.correo });

    estudianteId = await insertarExpediente(cliente, datos, { nombre: s.nombre, estado: situacion, genero: null, grupo: s.grupo }, porId, true);
    await cliente.query(`UPDATE estudiante SET usuario_id = $2 WHERE id = $1`, [estudianteId, usuarioId]);
  }

  await cliente.query(
    `UPDATE registro_solicitud SET estado = 'aprobada', usuario_id = $2, resuelta_por = $3, resuelta_en = now() WHERE id = $1`,
    [solicitudId, usuarioId, porId],
  );

  return { estado: "ok", usuarioId, estudianteId };
}
