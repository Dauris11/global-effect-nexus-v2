/**
 * Paleta ampliada (dic 2026). El portal se parecía demasiado a Asana: todo turquesa, tinta y gris.
 * Ahora hay diez tonos —la marca y nueve cálidos— para gráficas, tarjetas, avatares, etiquetas y
 * las secciones de los formularios. Botones, enlaces y navegación siguen en la marca; los estados
 * siguen en `status-*` (`status-map.ts`), porque un estado no debe confundirse con un adorno.
 *
 * Las clases van escritas enteras (Tailwind solo genera las que ve en el código) y salen de los
 * tokens `--coral-*`, `--menta-*`… de `globals.css`, que ya traen su valor en modo oscuro.
 */

export type Tono = "marca" | "coral" | "mango" | "menta" | "cielo" | "lavanda" | "frambuesa" | "ciruela" | "lima" | "arena";

export const TONOS: readonly Tono[] = ["marca", "coral", "menta", "lavanda", "mango", "cielo", "frambuesa", "lima", "ciruela", "arena"];

export type ClasesTono = {
  /** Fondo suave de una tarjeta, una sección o una insignia. */
  suave: string;
  /** Borde suave. */
  borde: string;
  /** Fondo sólido (icono sobre blanco, punto, barra). */
  solido: string;
  /** Texto o icono sobre el fondo suave. */
  texto: string;
};

export const CLASES_TONO: Record<Tono, ClasesTono> = {
  marca: { suave: "bg-marca-50", borde: "border-marca-100", solido: "bg-marca-500", texto: "text-marca-700" },
  coral: { suave: "bg-coral-50", borde: "border-coral-100", solido: "bg-coral-500", texto: "text-coral-700" },
  mango: { suave: "bg-mango-50", borde: "border-mango-100", solido: "bg-mango-500", texto: "text-mango-700" },
  menta: { suave: "bg-menta-50", borde: "border-menta-100", solido: "bg-menta-500", texto: "text-menta-700" },
  cielo: { suave: "bg-cielo-50", borde: "border-cielo-100", solido: "bg-cielo-500", texto: "text-cielo-700" },
  lavanda: { suave: "bg-lavanda-50", borde: "border-lavanda-100", solido: "bg-lavanda-500", texto: "text-lavanda-700" },
  frambuesa: { suave: "bg-frambuesa-50", borde: "border-frambuesa-100", solido: "bg-frambuesa-500", texto: "text-frambuesa-700" },
  ciruela: { suave: "bg-ciruela-50", borde: "border-ciruela-100", solido: "bg-ciruela-500", texto: "text-ciruela-700" },
  lima: { suave: "bg-lima-50", borde: "border-lima-100", solido: "bg-lima-500", texto: "text-lima-700" },
  arena: { suave: "bg-arena-50", borde: "border-arena-100", solido: "bg-arena-500", texto: "text-arena-700" },
};

/**
 * El mismo nombre da siempre el mismo tono (un módulo, una persona, una sección): el color ayuda a
 * reconocer, y eso solo sirve si no cambia de una visita a otra.
 */
export function tonoDeClave(clave: string): Tono {
  let h = 0;

  for (let i = 0; i < clave.length; i++) h = (h * 31 + clave.charCodeAt(i)) >>> 0;

  return TONOS[h % TONOS.length];
}

export const clasesDeClave = (clave: string): ClasesTono => CLASES_TONO[tonoDeClave(clave)];
