/**
 * La misma regla que `coincide_nombre` en SQL (migración 0205), para las listas que se filtran en memoria: cada
 * palabra escrita tiene que ser el COMIENZO de alguna palabra del texto, en cualquier orden, sin tildes ni
 * mayúsculas. Así «as» no trae a todo el que tenga una «a» y una «s» (reunión del 20 dic 2026).
 */
const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function coincideNombre(texto: string, busqueda: string): boolean {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);

  if (palabras.length === 0) return true;
  const del = normalizar(texto).split(/[\s\-]+/).filter(Boolean);

  return palabras.every((p) => del.some((d) => d.startsWith(p)));
}
