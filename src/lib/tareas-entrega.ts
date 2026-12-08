/**
 * Cómo se entrega una tarea y qué archivos admite (migración 0187). Lo comparten el panel del
 * docente, el del estudiante y las acciones del servidor, para que los tres digan lo mismo.
 */

export const MODOS_ENTREGA = ["texto", "archivo", "ambos"] as const;
export type ModoEntrega = (typeof MODOS_ENTREGA)[number];

export const esModoEntrega = (v: unknown): v is ModoEntrega => MODOS_ENTREGA.includes(v as ModoEntrega);

/** El docente elige grupos («Imagen»), no extensiones sueltas: así no hay que saber que jpg y jpeg son lo mismo. */
export const GRUPOS_FORMATO = {
  pdf: ["pdf"],
  imagen: ["jpg", "jpeg", "png"],
  word: ["docx"],
  zip: ["zip"],
} as const;
export type GrupoFormato = keyof typeof GRUPOS_FORMATO;

export const GRUPOS_POR_DEFECTO: readonly GrupoFormato[] = ["pdf", "imagen", "word"];

/** Los grupos que cubre una lista de extensiones guardada (para volver a marcarlos al editar). */
export function gruposDeFormatos(formatos: readonly string[] | null | undefined): GrupoFormato[] {
  if (!formatos?.length) return [...GRUPOS_POR_DEFECTO];
  const grupos = (Object.keys(GRUPOS_FORMATO) as GrupoFormato[]).filter((g) => GRUPOS_FORMATO[g].some((f) => formatos.includes(f)));
  return grupos.length ? grupos : [...GRUPOS_POR_DEFECTO];
}

export function formatosDeGrupos(grupos: readonly string[]): string[] {
  const validos = grupos.filter((g): g is GrupoFormato => Object.hasOwn(GRUPOS_FORMATO, g));

  return [...new Set((validos.length > 0 ? validos : GRUPOS_POR_DEFECTO).flatMap((g) => GRUPOS_FORMATO[g]))];
}

/**
 * Tope real de una entrega: 10 MB. Lo fija `MAXIMO_ENTREGA` (y las acciones de servidor no aceptan más de
 * 12 MB de cuerpo), así que el docente no puede prometer más: antes podía poner 100 y el archivo fallaba igual.
 */
export const MAXIMO_MB_ENTREGA = 10;

/** El texto escrito con formato (Markdown) cabe en 20 000 caracteres, como `entrega_texto_respuesta_largo`. */
export const MAXIMO_TEXTO_ENTREGA = 20000;

/** Instrucciones del docente con formato: holgadas, pero con tope. */
export const MAXIMO_DESCRIPCION_TAREA = 10000;
