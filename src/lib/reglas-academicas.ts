/**
 * Reglas académicas compartidas entre servidor y cliente.
 *
 * 1. Mínimo de Global Effect 360: cada becado universitario cursa al menos 2 clases
 *    por cuatrimestre, una por tanda. Son clases de la Fundación, no de la
 *    universidad: las materias de la carrera no cuentan para este mínimo.
 * 2. Tope de créditos universitarios: lo fija el reglamento de la universidad del
 *    becado, editable en su ficha (`topeCreditosDelEstudiante`,
 *    `src/server/universidades/reglas.ts`), con el general de Parámetros de respaldo.
 */

export const MINIMO_CLASES_360 = 2;

/**
 * Tope de créditos por período cuando no hay otro: el de cada universidad vive en su
 * ficha (`universidad.creditos_maximos_periodo`) y el general en Parámetros.
 */
export const TOPE_CREDITOS_GENERAL = 24;

export type EvaluacionMinimo360 = { aplica: boolean; minimo: number; tomadas: number; faltantes: number; cumplido: boolean };

/** Un estudiante es universitario cuando tiene una universidad registrada. */
export function esEstudianteUniversitario(
  universidad: string | null | undefined,
): boolean {
  return Boolean(universidad && universidad.trim().length > 0);
}

/**
 * Cómo va con el mínimo de clases de 360. `elegibles` son las que aún podría tomar: a quien solo le queda una del
 * programa se le pide una, y a quien ya lo aprobó entero, ninguna.
 */
export function evaluarMinimo360({ esUniversitario, tomadas, elegibles }: { esUniversitario: boolean; tomadas: number; elegibles: number }): EvaluacionMinimo360 {
  const minimo = esUniversitario ? Math.min(MINIMO_CLASES_360, tomadas + elegibles) : 0;
  const faltantes = Math.max(0, minimo - tomadas);

  return { aplica: minimo > 0, minimo, tomadas, faltantes, cumplido: faltantes === 0 };
}
