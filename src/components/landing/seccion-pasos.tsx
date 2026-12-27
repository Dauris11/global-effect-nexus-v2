import {
  KeyRound,
  LayoutDashboard,
  MailOpen,
  type LucideIcon,
} from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import {
  BANDA,
  CabeceraPregunta,
  CONTENEDOR,
  SECCION,
} from "@/components/landing/piezas";
import { CLASES_TONO, type Tono } from "@/lib/paleta-ampliada";
import { cn } from "@/lib/utils";

const ICONOS: Record<1 | 2 | 3, LucideIcon> = {
  1: MailOpen,
  2: KeyRound,
  3: LayoutDashboard,
};

const TONO: Record<1 | 2 | 3, Tono> = { 1: "coral", 2: "mango", 3: "menta" };

/**
 * «¿Cómo entro por primera vez?»: tres pasos sobre una línea que los une.
 *
 * Es lista ordenada (`<ol>`): el orden importa y así se anuncia a un lector de pantalla. La línea es
 * la que dice «esto va en secuencia» sin tres tarjetas iguales; en el móvil corre en vertical, a la
 * izquierda de los números. Se dibuja al revelarse la sección (`pasos-linea`, landing.css), y sin
 * JavaScript o con movimiento reducido ya está entera.
 */
export async function SeccionPasos() {
  const t = await getTranslations("landing");

  return (
    <section
      id="primer-acceso"
      aria-labelledby="pasos-titulo"
      className={cn(SECCION, BANDA.blanca)}
    >
      <div className={CONTENEDOR}>
        <CabeceraPregunta id="pasos-titulo" titulo={t("stepsTitle")} />

        <div className="rv pasos-host relative">
          {/* Línea de la secuencia: horizontal desde md, vertical en el móvil. Va del centro del primer círculo al del
              tercero, que con las columnas alineadas al titular cae a 1/3 del ancho menos 40 px (medio círculo y su hueco). */}
          <span
            aria-hidden
            className="absolute top-6 right-[calc(33.333%-40px)] left-6 hidden h-px bg-linea-fuerte md:block"
          />
          <span
            aria-hidden
            className="absolute top-6 bottom-6 left-6 w-px bg-linea-fuerte md:hidden"
          />
          {/* El avance en turquesa recorre la línea gris y va «encendiendo» cada paso al llegar. */}
          <span
            aria-hidden
            className="pasos-linea absolute top-6 right-[calc(33.333%-40px)] left-6 hidden h-0.5 -translate-y-px bg-marca-500 md:block"
          />
          <span
            aria-hidden
            className="pasos-linea-v absolute top-6 bottom-6 left-6 w-0.5 -translate-x-px bg-marca-500 md:hidden"
          />

          <ol className="relative grid list-none gap-8 md:grid-cols-3 md:gap-6">
            {([1, 2, 3] as const).map((n) => {
              const Icono = ICONOS[n];

              return (
                <li
                  key={n}
                  style={{ "--paso-i": n - 1 } as React.CSSProperties}
                  className="paso group flex items-center gap-5 md:flex-col md:items-start md:gap-5"
                >
                  {/* `bg-card` tapa la línea; el tono va encima porque en oscuro es translúcido. */}
                  <span className="paso-circulo relative shrink-0 rounded-full bg-card transition-transform duration-300 group-hover:-translate-y-1">
                    <span className={cn("flex size-12 items-center justify-center rounded-full", CLASES_TONO[TONO[n]].suave, CLASES_TONO[TONO[n]].texto)}>
                      <Icono aria-hidden className="size-5" />
                    </span>
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="font-mono text-meta text-tinta-3">
                      0{n}
                    </span>
                    <b className="text-[17px] leading-snug font-bold text-balance text-tinta md:text-lg">
                      {t(`step_${n}_t`)}
                    </b>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
