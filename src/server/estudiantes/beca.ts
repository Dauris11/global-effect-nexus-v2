import { consultar, consultarUna } from "@/lib/db";
import { SQL_HOY_RD } from "@/lib/fecha-rd";
import type { FaseComedor } from "@/lib/comedor";
import { faseComedor, type EstadoInscripcion } from "@/server/comida/consultas";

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

/**
 * El comedor se inscribe por NOMBRE (`inscripcion_comida` no exige estudiante), así que su fila es
 * la que coincide con el nombre sin importar mayúsculas ni espacios.
 */
export async function comidaDeHoy(nombre: string): Promise<ComidaDeHoy> {
  const [fase, fila] = await Promise.all([
    faseComedor(),
    consultarUna<{ estado: EstadoInscripcion }>(
      `SELECT estado FROM inscripcion_comida
        WHERE fecha = ${SQL_HOY_RD}
          AND lower(btrim(nombre)) = lower(btrim($1))
        LIMIT 1`,
      [nombre],
    ),
  ]);

  return { fase, estado: fila?.estado ?? null };
}
