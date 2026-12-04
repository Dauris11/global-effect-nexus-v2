import { KeyRound, LayoutDashboard, MailOpen, type LucideIcon } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { CabeceraPregunta, CONTENEDOR, SECCION } from "@/components/landing/piezas";
import { cn } from "@/lib/utils";

const ICONOS: Record<1 | 2 | 3, LucideIcon> = { 1: MailOpen, 2: KeyRound, 3: LayoutDashboard };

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
    <section id="primer-acceso" aria-labelledby="pasos-titulo" className={SECCION}>
      <div className={CONTENEDOR}>
        <CabeceraPregunta id="pasos-titulo" etiqueta={t("stepsTag")} titulo={t("stepsTitle")} />

        <div className="rv pasos-host relative">
          {/* Línea de la secuencia: horizontal desde md, vertical en el móvil. */}
          <span
            aria-hidden
            className="pasos-linea absolute top-6 right-[16.66%] left-[16.66%] hidden h-px bg-linea-fuerte md:block"
          />
          <span aria-hidden className="absolute top-6 bottom-6 left-6 w-px bg-linea-fuerte md:hidden" />

          <ol className="relative grid list-none gap-8 md:grid-cols-3 md:gap-6">
            {([1, 2, 3] as const).map((n) => {
              const Icono = ICONOS[n];

              return (
                <li key={n} className="flex items-center gap-5 md:flex-col md:gap-5 md:text-center">
                  <span
                    className={cn(
                      "relative flex size-12 shrink-0 items-center justify-center rounded-full border bg-background",
                      n === 1 ? "border-marca-500 text-marca-600 dark:text-marca-300" : "border-linea-fuerte text-tinta-2",
                    )}
                  >
                    <Icono aria-hidden className="size-5" />
                  </span>
                  <span className="flex flex-col gap-1 md:items-center">
                    <span className="font-mono text-meta text-tinta-3">0{n}</span>
                    <b className="text-[17px] leading-snug font-bold text-balance text-tinta md:text-lg">{t(`step_${n}_t`)}</b>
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
