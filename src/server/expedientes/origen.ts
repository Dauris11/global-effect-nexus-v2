import type { PoolClient } from "pg";

import { SQL_ES_PROFESOR, SQL_LICEO_DE_ESTUDIANTE } from "@/server/habitudes/profesores";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Cambio = { de: string | null; a: string };

/**
 * Guarda el liceo y el profesor elegidos de la lista en el formulario de Administración. Lo escrito a mano solo se
 * reemplaza si la persona eligió otro o marcó que el de la lista es el correcto; guardar otra cosa del expediente no lo
 * toca. Un campo vacío o ausente no quita lo que había. Devuelve lo que cambió, para la bitácora: el profesor decide
 * quién ve la ficha en Habitudes.
 */
export async function guardarOrigen(cliente: Pick<PoolClient, "query">, id: string, datos: FormData): Promise<{ liceo?: Cambio; profesor?: Cambio }> {
  const leer = (c: string) => String(datos.get(c) ?? "").trim();
  const [liceoId, profesorId] = [leer("liceo_id"), leer("reclutado_por")];
  const previo = (
    await cliente.query<{ liceo: string | null; profesor: string | null; centro_educativo: string | null; facilitador_habitudes: string | null }>(
      `SELECT ${SQL_LICEO_DE_ESTUDIANTE}::text AS liceo, e.reclutado_por::text AS profesor, e.centro_educativo, e.facilitador_habitudes
         FROM estudiante e WHERE e.id = $1`,
      [id],
    )
  ).rows[0];
  const cambios: { liceo?: Cambio; profesor?: Cambio } = {};

  if (!previo) return cambios;

  if (liceoId && (liceoId !== previo.liceo || leer("confirmar_liceo") === "1")) {
    const liceo = UUID.test(liceoId)
      ? (await cliente.query<{ nombre: string }>(`SELECT nombre FROM habitudes_liceo WHERE id = $1 AND (activo OR id = $2::uuid)`, [liceoId, previo.liceo])).rows[0]
      : null;

    if (!liceo) throw new Error("ORIGEN_INVALIDO");
    await cliente.query(`UPDATE estudiante SET liceo_id = $2, centro_educativo = $3 WHERE id = $1`, [id, liceoId, liceo.nombre]);
    // La lista de alumnos del liceo en Habitudes sigue al expediente, como al guardar la entrevista.
    // Si ya estuvo en ese liceo se reactiva aquella fila: (liceo, estudiante) es única.
    await cliente.query(
      `UPDATE habitudes_liceo_estudiante x SET activo = (x.liceo_id = $2)
        WHERE x.estudiante_id = $1
          AND EXISTS (SELECT 1 FROM habitudes_liceo_estudiante a WHERE a.estudiante_id = $1 AND a.activo)
          AND EXISTS (SELECT 1 FROM habitudes_liceo_estudiante b WHERE b.estudiante_id = $1 AND b.liceo_id = $2)`,
      [id, liceoId],
    );
    await cliente.query(
      `UPDATE habitudes_liceo_estudiante x SET liceo_id = $2
        WHERE x.estudiante_id = $1 AND x.activo AND x.liceo_id <> $2`,
      [id, liceoId],
    );
    cambios.liceo = { de: previo.centro_educativo, a: liceo.nombre };
  }

  if (profesorId && (profesorId !== previo.profesor || leer("confirmar_profesor") === "1")) {
    const profesor = UUID.test(profesorId)
      ? (
          await cliente.query<{ nombre: string }>(
            `SELECT u.nombre FROM usuario u JOIN rol r ON r.id = u.rol_id WHERE u.id = $1 AND (u.id = $2::uuid OR (u.activo AND ${SQL_ES_PROFESOR}))`,
            [profesorId, previo.profesor],
          )
        ).rows[0]
      : null;

    if (!profesor) throw new Error("ORIGEN_INVALIDO");
    await cliente.query(`UPDATE estudiante SET reclutado_por = $2, facilitador_habitudes = $3 WHERE id = $1`, [id, profesorId, profesor.nombre]);
    cambios.profesor = { de: previo.facilitador_habitudes, a: profesor.nombre };
  }

  return cambios;
}
