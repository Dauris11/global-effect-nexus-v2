/**
 * Reglas académicas compartidas entre servidor y cliente.
 *
 * 1. Mínimo cuatrimestral: cada estudiante universitario debe cursar al menos 2
 *    clases obligatorias por cuatrimestre.
 * 2. Tope de créditos universitarios: lo fija el reglamento de la universidad del
 *    becado, editable en su ficha (`topeCreditosDelEstudiante`,
 *    `src/server/universidades/reglas.ts`), con el general de Parámetros de respaldo.
 */

export const MINIMO_CLASES_UNIVERSITARIO_CUATRIMESTRE = 2;

/**
 * Tope de créditos por período cuando no hay otro: el de cada universidad vive en su
 * ficha (`universidad.creditos_maximos_periodo`) y el general en Parámetros.
 */
export const TOPE_CREDITOS_GENERAL = 24;

export type EvaluacionMinimoCuatrimestral = {
  aplica: boolean;
  minimo: number;
  clases360: number;
  clasesCarrera: number;
  tomadas: number;
  faltantes: number;
  cumplido: boolean;
};

/** Un estudiante es universitario cuando tiene una universidad registrada. */
export function esEstudianteUniversitario(
  universidad: string | null | undefined,
): boolean {
  return Boolean(universidad && universidad.trim().length > 0);
}

/**
 * Evalúa el cumplimiento del mínimo obligatorio de 2 clases por cuatrimestre.
 * Para estudiantes no universitarios, la regla no aplica (`cumplido: true`).
 */
export function evaluarMinimoCuatrimestral({
  esUniversitario,
  clases360,
  clasesCarrera,
}: {
  esUniversitario: boolean;
  clases360: number;
  clasesCarrera: number;
}): EvaluacionMinimoCuatrimestral {
  const tomadas = Math.max(0, clases360) + Math.max(0, clasesCarrera);

  if (!esUniversitario) {
    return {
      aplica: false,
      minimo: 0,
      clases360: Math.max(0, clases360),
      clasesCarrera: Math.max(0, clasesCarrera),
      tomadas,
      faltantes: 0,
      cumplido: true,
    };
  }

  const faltantes = Math.max(0, MINIMO_CLASES_UNIVERSITARIO_CUATRIMESTRE - tomadas);

  return {
    aplica: true,
    minimo: MINIMO_CLASES_UNIVERSITARIO_CUATRIMESTRE,
    clases360: Math.max(0, clases360),
    clasesCarrera: Math.max(0, clasesCarrera),
    tomadas,
    faltantes,
    cumplido: faltantes === 0,
  };
}

