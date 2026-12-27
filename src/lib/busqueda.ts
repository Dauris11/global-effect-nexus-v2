/**
 * Búsqueda por palabras para listas cortas que ya están en memoria (mapa del sitio, manual). No exige que cada palabra
 * coincida: «dónde veo la base de conocimientos» no es una frase que aparezca en ninguna etiqueta. Quita las palabras
 * vacías, ignora tildes y plurales, y ordena por cuántas acierta cada elemento.
 */
const VACIAS = new Set([
  "de", "del", "la", "el", "los", "las", "un", "una", "y", "o", "en", "a", "al", "que", "por", "para", "con",
  "donde", "esta", "ver", "veo", "puedo", "como", "se", "mi", "mis", "hay", "hago", "hacer", "hace", "quiero", "necesito", "no",
  "where", "is", "the", "of", "to", "see", "find", "how", "do", "i", "can", "my", "an", "and",
]);

/** «conocimientos» → «conocimiento»: un plural simple no debe impedir el acierto. */
const raiz = (p: string) => (p.length > 4 && p.endsWith("s") ? p.slice(0, -1) : p);

export const palabrasDe = (texto: string): string[] =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(raiz);

/** Sin la vocal final, «registro» también encuentra «registrar» y «registra». */
const sinVocalFinal = (p: string) => (p.length > 5 ? p.replace(/[aeio]$/, "") : p);

export const terminosDe = (consulta: string): string[] => palabrasDe(consulta).filter((p) => !VACIAS.has(p)).map(sinVocalFinal);

/** Cuántos términos aparecen (por el principio de la palabra). */
export const aciertos = (terminos: readonly string[], palabras: readonly string[]): number =>
  terminos.filter((t) => palabras.some((p) => p.startsWith(t))).length;
