import { consultarUna } from "@/lib/db";
import { TOPE_CREDITOS_GENERAL } from "@/lib/reglas-academicas";
import { parametros } from "@/server/parametros/consultas";

/**
 * Tope de créditos por período del estudiante: el que dice el reglamento de SU
 * universidad (ficha de la universidad, migración 0200) y, si la universidad no lo
 * tiene o el estudiante no tiene universidad enlazada, el general de Parámetros.
 * Antes eran cuatro parámetros con el nombre de cada universidad: una nueva caía al
 * general sin que nadie pudiera darle el suyo.
 */
export async function topeCreditosDelEstudiante(
  estudianteId: string | null,
): Promise<{ tope: number; etiquetaUniversidad: string | null }> {
  const [fila, valores] = await Promise.all([
    estudianteId
      ? consultarUna<{ siglas: string | null; tope: number | null; texto: string | null }>(
          `SELECT u.siglas, u.creditos_maximos_periodo::int AS tope, e.universidad AS texto
             FROM estudiante e LEFT JOIN universidad u ON u.id = e.universidad_id
            WHERE e.id = $1`,
          [estudianteId],
        )
      : null,
    parametros(),
  ]);
  const general = Number(valores["becas.creditos_maximos_cuatrimestre"]);

  return {
    tope: fila?.tope ?? (Number.isFinite(general) && general > 0 ? general : TOPE_CREDITOS_GENERAL),
    etiquetaUniversidad: fila?.siglas ?? (fila?.texto?.trim() || null),
  };
}
