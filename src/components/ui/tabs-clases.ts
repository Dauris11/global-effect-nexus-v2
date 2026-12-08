/**
 * Clases de la pestaña estándar (ronda 4: 40 px, 14 px, solo subrayado). Viven aparte de `tabs.tsx`
 * porque ese archivo es «use client»: desde un componente de servidor, importar una constante de él
 * daría una referencia de cliente y no el texto. Las usan `TabsList`/`TabsTrigger` y `PestanasEnlace`.
 */
/**
 * `overflow-y-hidden` explícito: con solo `overflow-x-auto` el navegador vuelve `auto` también el eje vertical, y
 * como la raya de la pestaña activa sobresale 3 px, la fila se podía arrastrar en diagonal con el dedo (expediente
 * en el móvil, dic 2026). `overscroll-x-contain`: al llegar al final no tira de la página ni del gesto «atrás».
 */
export const CLASES_LISTA_PESTANAS =
  "sin-barra inline-flex h-10 w-full max-w-full items-end justify-start gap-6 overflow-x-auto overflow-y-hidden overscroll-x-contain border-b border-linea text-tinta-2";

export const CLASES_PESTANA = [
  "group/tab relative -mb-px inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap border-b-2 border-transparent px-1 text-sm font-medium transition-colors duration-(--duracion-rapida) hover:text-marca-700",
  "data-[state=active]:font-semibold data-[state=active]:text-marca-700",
  "after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-marca-500 after:scale-x-0 after:transition-transform after:duration-(--duracion-media) after:ease-salida hover:after:scale-x-50 hover:after:bg-marca-300 data-[state=active]:after:scale-x-100 data-[state=active]:after:bg-marca-500",
  "focus-visible:ring-ring outline-none focus-visible:ring-2 focus-visible:ring-inset",
  "disabled:pointer-events-none disabled:opacity-50",
  "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
].join(" ");
