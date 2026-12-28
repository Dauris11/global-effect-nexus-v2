import { cn } from "@/lib/utils";

/**
 * Piezas de maquetación que comparten todas las secciones de la landing.
 *
 * Viven juntas y no en `ui/` porque solo tienen sentido aquí: el contenedor de
 * la landing y las cabeceras de sección.
 * Si mañana cambia el ancho o el margen de la página, cambia en un sitio y no
 * en nueve secciones.
 */

/**
 * Mismo ancho y margen lateral que el portal (docs/09 §2.7): 1280 px y 16 /
 * 24 / 32 px a los lados. Así pasar de la landing al portal no "salta".
 */
export const CONTENEDOR = "mx-auto w-full max-w-[1280px] px-4 md:px-6 lg:px-8";

/**
 * Aire de cada sección. `scroll-mt` deja sitio a la barra fija. La división la hace el fondo (`BANDA`), no el hueco: por
 * eso basta con 64 / 96 px.
 */
export const SECCION = "scroll-mt-16 py-16 md:py-24";

/**
 * Fondo de cada sección, de borde a borde. Antes todas compartían el lienzo gris con una línea casi del mismo tono y la
 * portada se leía como un solo bloque. Nunca van dos iguales seguidas; colores planos, sin degradado.
 */
export const BANDA = {
  /** Contenido sin tarjetas: la lista y los pasos se leen mejor sobre blanco. */
  blanca: "bg-card",
  /** Contenido en tarjetas blancas: el tinte de marca las despega del fondo. */
  tinte: "bg-brand-100/70 dark:bg-brand-50",
  /** El tono del hero, para lo que se quiere destacar en medio. */
  oscura: "bg-brand-950 text-white",
  /**
   * Solo el pie: negro, para que cierre la página sin confundirse con la banda oscura de la descarga. Sale de `--gray-950`
   * y no de `tinta`, que en oscuro se invierte a claro. La línea de arriba lo separa cuando la sección anterior también es
   * oscura (tema oscuro).
   */
  negra: "bg-(--gray-950) text-white",
} as const;

/**
 * Las secciones claras seguidas van en una hoja de esquinas redondeadas que se posa sobre las bandas oscuras (hero, descarga
 * y pie). El margen negativo la monta 32 px encima, así que la banda oscura vecina reserva ese hueco (`ANTES_DE_HOJA`,
 * `DESPUES_DE_HOJA`). `overflow-clip` y no `hidden`: con `hidden` dejaría de funcionar la columna fija de las preguntas.
 * `bg-card` debajo porque el tinte es translúcido y dejaba ver la banda oscura en la unión.
 */
export const HOJA = "relative z-10 -my-8 overflow-clip rounded-hoja bg-card";
export const ANTES_DE_HOJA = "pb-8";
export const DESPUES_DE_HOJA = "pt-8";

/**
 * Titular de sección de la landing. Más grande que `texto-titulo-seccion`
 * (22 px), que es la medida del portal: en la portada cada sección abre con
 * su titular y es lo que lee quien baja rápido.
 */
export const TITULO_SECCION =
  "text-[28px] leading-[1.12] font-semibold tracking-[-0.025em] text-balance text-tinta md:text-[40px]";

/** Título de sección con una acción opcional a la derecha. */
export function CabeceraSeccion({
  titulo,
  accion,
  id,
}: {
  titulo: string;
  accion?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="rv flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h2 id={id} className={TITULO_SECCION}>
          {titulo}
        </h2>
      </div>
      {accion}
    </div>
  );
}

/**
 * Etiqueta de sección sobre el titular (`Qué puedes hacer`, `Primer acceso`). Es
 * una pastilla de marca con tokens `marca-*`, que ya se invierten en oscuro.
 */
export function Etiqueta({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-marca-200 bg-card px-3 py-1 text-[13px] font-semibold text-marca-700">
      {children}
    </span>
  );
}

/**
 * Cabecera de las secciones del portal: etiqueta y titular en forma de PREGUNTA. El
 * H2 es la pregunta que una persona (o un buscador) se hace de verdad; va en el
 * HTML del servidor para que se lea sin JavaScript.
 */
export function CabeceraPregunta({
  etiqueta,
  titulo,
  id,
}: {
  /** Opcional: una sección puede ir sin la píldora sobre el título (dic 2026, «Primer acceso»). */
  etiqueta?: string;
  titulo: string;
  /** Ya no se pinta (se quitaron las descripciones bajo los títulos); se acepta mientras `page.tsx` la pase. */
  respuesta?: string;
  id?: string;
}) {
  return (
    <div className="rv mb-10 max-w-[640px]">
      {etiqueta && <Etiqueta>{etiqueta}</Etiqueta>}
      <h2 id={id} className={cn(TITULO_SECCION, etiqueta && "mt-3.5")}>
        {titulo}
      </h2>
    </div>
  );
}
