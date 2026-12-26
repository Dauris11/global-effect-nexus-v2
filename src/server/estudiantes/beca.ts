import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import type { FaseComedor } from "@/lib/comedor";
import { faseComedor, type EstadoInscripcion } from "@/server/comida/consultas";
import { SQL_ES_SUYA } from "@/server/comida/nucleo";

/**
 * Lo de «Mi beca» que no tenía consulta propia: el almuerzo de hoy y si el
 * transporte aplica a este estudiante.
 */

/** Zonas que usan la guagua (regla 16: solo estas cinco). */
// «Sabana Rey» es como la escribe la ruta (0126); «Saba Rey», como la dicen. Las dos valen.
const ZONAS_TRANSPORTE = ["rincon", "jima", "ranchito", "saba rey", "sabana rey", "rancho viejo"];

const sinAcentos = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * ¿Le toca transporte? Sí si vive en una de las cinco zonas o si ya tiene una
 * inscripción activa (aunque la zona no esté escrita en su ficha): ofrecerle
 * «Inscribirme» a quien ya está inscrito sería absurdo, y esconderle el estado
 * a quien lo usa, peor. La comida NO entra en esta cuenta (regla 16).
 */
export async function usaTransporte(estudianteId: string | null): Promise<boolean> {
  if (!estudianteId) return false;

  const [vivienda, inscripcion] = await Promise.all([
    consultarUna<{ comunidad: string | null; direccion: string | null }>(
      `SELECT comunidad, direccion FROM perfil_vivienda WHERE estudiante_id = $1`,
      [estudianteId],
    ),
    consultarUna<{ id: string }>(
      `SELECT id FROM transporte_inscripcion_recurrente
        WHERE estudiante_id = $1 AND activo = true LIMIT 1`,
      [estudianteId],
    ),
  ]);

  if (inscripcion) return true;
  const lugar = sinAcentos(`${vivienda?.comunidad ?? ""} ${vivienda?.direccion ?? ""}`);

  return ZONAS_TRANSPORTE.some((zona) => lugar.includes(zona));
}

export type ComidaDeHoy = {
  /** Fase del comedor AHORA (la hora la decide la base). */
  fase: FaseComedor;
  /** Su fila de hoy, o `null` si no se ha apuntado. */
  estado: EstadoInscripcion | null;
};

/** Su fila de hoy por su expediente (o por el nombre si se apuntó en la página pública): nunca la de otro que se llame igual. */
export async function comidaDeHoy(estudianteId: string | null): Promise<ComidaDeHoy> {
  const [fase, fila] = await Promise.all([
    faseComedor(),
    consultarUna<{ estado: EstadoInscripcion }>(
      `SELECT i.estado FROM estudiante e JOIN inscripcion_comida i ON ${SQL_ES_SUYA}
        WHERE e.id = $1 AND i.fecha = ${SQL_HOY_RD}
        ORDER BY i.estado IN ('inscrito', 'espera') DESC, i.estudiante_id IS NULL LIMIT 1`,
      [estudianteId],
    ),
  ]);

  return { fase, estado: fila?.estado ?? null };
}
