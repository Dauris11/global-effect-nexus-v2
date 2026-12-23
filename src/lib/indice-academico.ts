/**
 * Índice académico según las reglas de CADA universidad (columnas de
 * `universidad`: puntos por letra, retirada en el divisor, redondeo). No hay un
 * índice «de la Fundación»: cada institución lo calcula a su manera y el
 * sistema solo aplica lo que esté guardado en su fila.
 *
 * `R` es retirada: no suma puntos, y si la universidad lo pide sus créditos
 * entran en el divisor. Una letra sin regla (p. ej. `P` de seminario, que
 * trae 0 créditos) no pesa; si trae créditos se devuelve en `sinRegla` en vez
 * de adivinar su valor.
 */

export type ReglasIndice = {
  puntosPorLetra: Record<string, number>;
  retiradaCuentaEnDivisor: boolean;
  redondeo: "truncar" | "redondear";
};

export type Cursada = { creditos: number; resultado: string };

export type ResultadoIndice = {
  puntos: number;
  /** Créditos que pesan en el divisor (incluye retiradas si la regla lo pide). */
  creditosDivisor: number;
  /** Créditos efectivamente aprobados o calificados, sin retiradas. */
  creditosCursados: number;
  indice: number | null;
  sinRegla: string[];
};

export const RETIRADA = "R";

/**
 * Escala numérica (UASD, Res. 2003-084): la calificación es la nota de 0 a 100 y el índice es el
 * promedio ponderado de esas notas, sin letras de por medio (Art. 11). Se reconoce por la forma del
 * resultado («85», «72.5»): las universidades de letras nunca guardan números, así que no cambia nada
 * para ellas. Una nota de 30 o menos cuenta como retirada y no se computa (Arts. 12 y 39).
 */
export const NOTA_RETIRADA_MAXIMA = 30;
export const NOTA_APROBATORIA_NUMERICA = 70;

export function notaNumerica(resultado: string): number | null {
  const t = resultado.trim().replace(",", ".");

  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);

  return n <= 100 ? n : null;
}
/** Calificaciones oficiales sin puntuación en el índice (UCATECI Art. 34.2). */
export const LETRAS_SIN_PUNTUACION = ["I", "IT", "P", "NP"] as const;
const CONJUNTO_SIN_PUNTUACION = new Set<string>(LETRAS_SIN_PUNTUACION);

export function calcularIndice(cursadas: readonly Cursada[], reglas: ReglasIndice): ResultadoIndice {
  let puntos = 0;
  let divisor = 0;
  let cursados = 0;
  let numerica = false;
  const sinRegla = new Set<string>();

  for (const c of cursadas) {
    const letra = c.resultado.trim().toUpperCase();

    if (letra === RETIRADA) {
      if (reglas.retiradaCuentaEnDivisor) divisor += c.creditos;
      continue;
    }

    if (CONJUNTO_SIN_PUNTUACION.has(letra)) {
      continue;
    }

    const nota = notaNumerica(letra);

    if (nota !== null) {
      // Escala numérica: 30 o menos es retirada y no pesa en el índice (UASD Art. 12).
      if (nota <= NOTA_RETIRADA_MAXIMA) continue;
      numerica = true;
      puntos += nota * c.creditos;
      divisor += c.creditos;
      cursados += c.creditos;
      continue;
    }

    const valor = reglas.puntosPorLetra[letra];

    if (valor === undefined) {
      if (c.creditos > 0) sinRegla.add(letra);
      continue;
    }

    puntos += valor * c.creditos;
    divisor += c.creditos;
    cursados += c.creditos;
  }

  if (divisor === 0) return { puntos, creditosDivisor: 0, creditosCursados: cursados, indice: null, sinRegla: [...sinRegla] };

  // Se trabaja en enteros (centésimas, o décimas en la escala numérica: UASD Art. 11): 746/209 = 3,5694… y truncar a
  // 2 decimales con `toFixed` redondearía a 3,57; con `+ 1e-9` también evitamos que x.xx5 caiga hacia abajo por
  // representación binaria al redondear. La misma regla está en SQL: `indice_estudiante` (migración 0218).
  const factor = numerica ? 10 : 100;
  const escalado = (puntos * factor) / divisor;
  const redondeado = (reglas.redondeo === "truncar" ? Math.floor(escalado + 1e-9) : Math.round(escalado + 1e-9)) / factor;

  return { puntos, creditosDivisor: divisor, creditosCursados: cursados, indice: redondeado, sinRegla: [...sinRegla] };
}

/**
 * ¿Es un índice de 0 a 100? Se sabe por el valor: el de letras no pasa de 4 (tope del formulario, 10) y uno numérico
 * nunca baja de 30, porque las notas de 30 o menos no se computan.
 */
export const esEscalaNumerica = (indice: number) => indice > 10;

/**
 * Mínimo con el que se compara un índice: el general de Parámetros está sobre 4, así que a uno de 0 a 100 le toca el
 * de su universidad. Las universidades de letras siguen con el general hasta que la Fundación decida cuál manda.
 */
export const minimoParaIndice = (indice: number | null, general: number, deSuUniversidad: number | null) =>
  indice !== null && esEscalaNumerica(indice) ? (deSuUniversidad ?? NOTA_APROBATORIA_NUMERICA) : general;

/** Un índice como se escribe: un decimal en la escala de 0 a 100 y dos en la de letras. */
export const textoIndice = (indice: number) => indice.toFixed(esEscalaNumerica(indice) ? 1 : 2);

/** Lee «A=4, B=3…» (texto de un formulario) como reglas; `null` si no es válido. */
export function leerPuntosPorLetra(texto: string): Record<string, number> | null {
  const mapa: Record<string, number> = {};

  for (const par of texto.split(/[,;\n]/)) {
    if (!par.trim()) continue;
    const m = /^\s*([A-Za-z][A-Za-z+\-]{0,2})\s*=\s*(\d(?:[.,]\d{1,2})?)\s*$/.exec(par);

    if (!m) return null;
    const valor = Number(m[2].replace(",", "."));

    if (valor > 10 || m[1].toUpperCase() === RETIRADA) return null;
    mapa[m[1].toUpperCase()] = valor;
  }

  return Object.keys(mapa).length > 0 ? mapa : null;
}

export function textoDePuntos(mapa: Record<string, number>): string {
  return Object.entries(mapa).map(([l, v]) => `${l}=${v}`).join(", ");
}
