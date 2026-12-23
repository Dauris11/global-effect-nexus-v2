import { enTransaccion } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";

import { obtenerPasajerosHorario } from "./consultas";

/**
 * Marca (o desmarca) que un pasajero subió hoy a ese viaje. Devuelve su nombre, o `null` si no va en él: la clave que
 * manda el navegador solo vale si está en la lista de hoy.
 */
export async function marcarAbordajeEnBase(horarioId: string, clave: string, subio: boolean, usuarioId: string): Promise<string | null> {
  const pasajero = (await obtenerPasajerosHorario(horarioId)).find((p) => p.clave === clave);

  if (!pasajero) return null;
  await enTransaccion(async (c) => {
    await c.query(
      `INSERT INTO transporte_pasajero_dia (fecha, horario_id, clave, abordo_en, abordo_por)
       VALUES (${SQL_HOY_RD}, $1, $2, CASE WHEN $3::boolean THEN now() END, CASE WHEN $3::boolean THEN $4::uuid END)
       ON CONFLICT (fecha, horario_id, clave) DO UPDATE SET abordo_en = EXCLUDED.abordo_en, abordo_por = EXCLUDED.abordo_por`,
      [horarioId, clave, subio, usuarioId],
    );
    // Los puntuales tienen además su propia marca de antes (`presente`): sin ponerla igual, deshacer no se vería.
    await c.query(
      `UPDATE transporte_inscripcion_diaria SET presente = $3
        WHERE horario_id = $1 AND fecha = ${SQL_HOY_RD} AND coalesce(estudiante_id::text, id::text) = $2 AND presente IS DISTINCT FROM $3`,
      [horarioId, clave, subio],
    );
  });

  return pasajero.nombre;
}
