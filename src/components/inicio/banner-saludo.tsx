import { Moon, Sun, Sunset } from "@/components/ui/icon";

import { franjaDelDia } from "@/lib/fechas";
import { cn } from "@/lib/utils";

const ZONA = "America/Santo_Domingo";

/**
 * Saludo de `/inicio` (dic 2026, estilo cálido): un banner con velo de marca, la fecha, el saludo y el
 * resumen del día, y unos círculos planos de la paleta ampliada a la derecha. Sustituye al
 * `PageHeader` en Inicio porque es la primera pantalla de cada día: tiene que sentirse de la
 * Fundación y no de un gestor de tareas. Sin degradados (norma 2b) y sin imágenes que descargar.
 *
 * La franja del día (sol, atardecer, luna) sale de la hora de RD, no de la del servidor (UTC).
 */
export function BannerSaludo({
  titulo,
  resumen,
  acciones,
  locale,
}: {
  titulo: string;
  resumen?: React.ReactNode;
  acciones?: React.ReactNode;
  locale: string;
}) {
  const ahora = new Date();
  const Icono = { morning: Sun, afternoon: Sunset, evening: Moon }[franjaDelDia(ahora)];
  const fecha = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-DO", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA }).format(ahora);

  return (
    <section className="relative isolate overflow-hidden rounded-hoja border border-marca-100 bg-marca-50 px-5 py-6 sm:px-8 sm:py-7">
      {/* Decoración: círculos planos de la paleta, detrás del texto y fuera del lector de pantalla. */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-80 sm:block">
        <span className="absolute -top-14 -right-10 size-44 rounded-full bg-coral-100" />
        <span className="absolute right-28 -bottom-12 size-28 rounded-full bg-mango-100" />
        <span className="absolute top-8 right-52 size-12 rounded-full bg-menta-100" />
        <span className="absolute right-10 bottom-6 size-6 rounded-full bg-lavanda-500 opacity-60" />
        <span className="absolute top-6 right-40 size-3 rounded-full bg-cielo-500 opacity-70" />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 basis-64 items-start gap-4">
          <span aria-hidden className={cn("hidden size-12 shrink-0 items-center justify-center rounded-card bg-card text-mango-700 shadow-card sm:flex")}>
            <Icono className="size-6" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="text-meta font-semibold text-marca-700 first-letter:uppercase">{fecha}</p>
            <h1 className="mt-0.5 text-[26px] leading-tight font-bold tracking-tight text-tinta sm:text-[28px]">{titulo}</h1>
            {resumen && <p className="text-body mt-1.5 max-w-xl text-tinta-2">{resumen}</p>}
          </div>
        </div>
        {acciones && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{acciones}</div>}
      </div>
    </section>
  );
}
