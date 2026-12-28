/**
 * De qué liceo viene y qué profesor lo trajo. Manda lo elegido de la lista; lo escrito a mano de antes no se borra: donde
 * dice otra cosa se enseña, para que una persona decida cuál vale.
 */
type Origen = { liceo_nombre: string | null; centro_educativo: string | null; reclutado_por_nombre: string | null; facilitador_habitudes: string | null };

/** Igual que `nombreComparable` en SQL: el filtro «por confirmar» y la ficha tienen que decir lo mismo. */
const llano = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const distinto = (elegido: string | null, escrito: string | null) => (escrito?.trim() && (!elegido || llano(elegido) !== llano(escrito)) ? escrito.trim() : null);

/** `…Escrito`: el texto a mano que no coincide con lo elegido (o que está sin elegir); `null` si no hay nada que decidir. */
export function origenDe(e: Origen) {
  return {
    liceo: e.liceo_nombre ?? e.centro_educativo,
    liceoEscrito: distinto(e.liceo_nombre, e.centro_educativo),
    profesor: e.reclutado_por_nombre ?? e.facilitador_habitudes,
    profesorEscrito: distinto(e.reclutado_por_nombre, e.facilitador_habitudes),
  };
}
