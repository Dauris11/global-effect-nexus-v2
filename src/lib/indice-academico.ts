/**
 * Índice académico según las reglas de CADA universidad (columnas de
 * `universidad`: puntos por letra, retiradas, repetidas, redondeo, decimales). No hay un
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
  decimales: number;
  /** `ultima`: una materia repetida pesa una vez, con su último resultado. `todas`: pesa cada intento. */
  repetidas: "ultima" | "todas";
  /** Cortes de la escala de 0 a 100; las universidades de letras no los usan. */
  notaAprobatoria: number;
  notaRetiradaMaxima: number;
};

export type FilaReglas = {
  puntos_por_letra: Record<string, number>;
  letra_minima_aprobar: string;
  retirada_cuenta_en_divisor: boolean;
  redondeo_indice: "truncar" | "redondear";
  decimales_indice: number;
  repetidas_indice: "ultima" | "todas";
  nota_aprobatoria: number;
  nota_retirada_maxima: number;
};

/** Las columnas de `FilaReglas` para un SELECT: así ninguna consulta se deja una regla fuera. */
export const columnasReglas = (alias: "u" | "universidad") =>
  ["puntos_por_letra", "letra_minima_aprobar", "retirada_cuenta_en_divisor", "redondeo_indice", "decimales_indice", "repetidas_indice", "nota_aprobatoria", "nota_retirada_maxima"]
    .map((c) => `${alias}.${c}`)
    .join(", ");

export const reglasDeFila = (f: FilaReglas): ReglasIndice & { letraMinima: string } => ({
  puntosPorLetra: f.puntos_por_letra,
  letraMinima: f.letra_minima_aprobar,
  retiradaCuentaEnDivisor: f.retirada_cuenta_en_divisor,
  redondeo: f.redondeo_indice,
  decimales: f.decimales_indice,
  repetidas: f.repetidas_indice,
  notaAprobatoria: f.nota_aprobatoria,
  notaRetiradaMaxima: f.nota_retirada_maxima,
});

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
 * para ellas. Con qué nota se aprueba (70) y hasta cuál cuenta como retirada (30, Arts. 12 y 39) lo dice su ficha.
 */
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
      if (nota <= reglas.notaRetiradaMaxima) continue;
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

  // Se trabaja en enteros (centésimas o décimas, según la universidad): 746/209 = 3,5694… y truncar a
  // 2 decimales con `toFixed` redondearía a 3,57; con `+ 1e-9` también evitamos que x.xx5 caiga hacia abajo por
  // representación binaria al redondear. La misma regla está en SQL: `indice_estudiante` (migración 0231).
  const factor = 10 ** reglas.decimales;
  const escalado = (puntos * factor) / divisor;
  const redondeado = (reglas.redondeo === "truncar" ? Math.floor(escalado + 1e-9) : Math.round(escalado + 1e-9)) / factor;

  return { puntos, creditosDivisor: divisor, creditosCursados: cursados, indice: redondeado, sinRegla: [...sinRegla] };
}

/**
 * ¿Es un índice de 0 a 100? Se sabe por el valor: el de letras no pasa de 4 (tope del formulario, 10) y uno numérico
 * nunca baja de 10, porque la nota de retirada (mínimo 10 en la ficha) no se computa.
 */
export const esEscalaNumerica = (indice: number) => indice > 10;

/**
 * Mínimo con el que se compara un índice: el de su universidad y, si no tiene, el general de Parámetros, que está
 * sobre 4 y por eso no le sirve a uno de 0 a 100.
 */
export const minimoParaIndice = (indice: number | null, general: number, deSuUniversidad: number | null) =>
  deSuUniversidad ?? (indice !== null && esEscalaNumerica(indice) ? NOTA_APROBATORIA_NUMERICA : general);

/** ¿La universidad califica de 0 a 100? Lo dice la escala de su ficha. */
export const calificaSobreCien = (indiceMaximo: number | null | undefined) => esEscalaNumerica(indiceMaximo ?? 0);

/** Un índice como se escribe: dos decimales en la escala de letras; en la de 0 a 100, uno salvo que tenga dos. */
export const textoIndice = (indice: number) =>
  indice.toFixed(esEscalaNumerica(indice) && Math.abs(indice * 10 - Math.round(indice * 10)) < 1e-6 ? 1 : 2);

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
