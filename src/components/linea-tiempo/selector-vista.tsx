import { CalendarClock, CalendarRange, GanttChartSquare, type LucideIcon } from "@/components/ui/icon";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type VistaLineaTiempo = "dia" | "semana" | "gantt";

const VISTAS: { valor: VistaLineaTiempo; icono: LucideIcon; href: string }[] = [
  { valor: "dia", icono: CalendarClock, href: "/proyectos/linea-de-tiempo?vista=dia" },
  { valor: "semana", icono: CalendarRange, href: "/proyectos/linea-de-tiempo?vista=semana" },
  { valor: "gantt", icono: GanttChartSquare, href: "/proyectos/linea-de-tiempo" },
];

/**
 * Día · Semana · Línea de tiempo.
 *
 * Día y Semana son el calendario con las horas de arriba abajo (como Google Calendar): ahí se ve lo
 * que toca en una jornada sin desplazarse de lado. La línea de tiempo es el Gantt horizontal, que
 * sirve para semanas y meses. Son enlaces y no estado: la vista queda en la URL y se puede compartir.
 */
export function SelectorVistaTiempo({ actual, etiquetas }: { actual: VistaLineaTiempo; etiquetas: Record<VistaLineaTiempo, string> }) {
  return (
    <nav aria-label={etiquetas.gantt} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-linea bg-card p-1">
      {VISTAS.map(({ valor, icono: Icono, href }) => (
        <Link
          key={valor}
          href={href}
          aria-current={actual === valor ? "page" : undefined}
          className={cn(
            "text-label inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[8px] px-3 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            actual === valor ? "bg-marca-500 text-white" : "text-tinta-2 hover:bg-muted hover:text-tinta",
          )}
        >
          <Icono aria-hidden className="size-4" />
          {etiquetas[valor]}
        </Link>
      ))}
    </nav>
  );
}
