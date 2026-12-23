import { datosDeActivo, resolverCatalogo } from "@/server/universidades/catalogo-estudiante";

type Cliente = { query: (sql: string, valores: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

export type ResultadoBecado = { motivo: "no_externo" | "faltan_datos" | "expediente_repetido" } | { motivo: "ok"; estudianteId: string; nombre: string };

/**
 * Un externo de 360 pasa a becado sobre su MISMA ficha y su misma cuenta: por eso conserva clases, entregas, notas y
 * asistencia. Se le exige lo mismo que a cualquiera que pasa a activo. Si ya tiene otro expediente con ese correo no se
 * convierte: quedarían dos becados de la misma persona.
 */
export async function pasarABecadoEnBase(cliente: Cliente, d: { usuarioId: string; autorId: string; fecha: string; grupo: number | null; datos: FormData }): Promise<ResultadoBecado> {
  const e = (await cliente.query(`SELECT id, nombre, email::text AS email FROM estudiante WHERE usuario_id = $1 AND tipo::text = 'externo' FOR UPDATE`, [d.usuarioId])).rows[0] as { id: string; nombre: string; email: string | null } | undefined;

  if (!e) return { motivo: "no_externo" };
  const matricula = String(d.datos.get("matricula") ?? "").trim().slice(0, 40) || null;
  const catalogo = await resolverCatalogo(cliente, d.datos);

  if (!catalogo || !datosDeActivo(catalogo, matricula)) return { motivo: "faltan_datos" };
  const otro = await cliente.query(`SELECT 1 FROM estudiante WHERE id <> $1 AND lower(email::text) = lower($2)`, [e.id, e.email]);

  if (otro.rows.length > 0) return { motivo: "expediente_repetido" };
  await cliente.query(
    `UPDATE estudiante
        SET tipo = 'becado', estado = 'activo', universidad_id = $2::uuid, carrera_id = $3::uuid, pensum_id = $4::uuid,
            universidad = $5, programa = $6, matricula = $7, fecha_ingreso = $8::date, grupo = $9
      WHERE id = $1`,
    [e.id, catalogo.universidadId, catalogo.carreraId, catalogo.pensumId, catalogo.siglas, catalogo.carrera, matricula, d.fecha, d.grupo],
  );
  await cliente.query(
    `INSERT INTO estudiante_etapa (estudiante_id, estado_anterior, estado_nuevo, usuario_id, motivo, fecha_efectiva)
     VALUES ($1, NULL, 'activo', $2, $3, $4::date)`,
    [e.id, d.autorId, `Pasó de externo de Global Effect 360 a becado · ${catalogo.siglas} (${catalogo.carrera})`, d.fecha],
  );

  return { motivo: "ok", estudianteId: e.id, nombre: e.nombre };
}
