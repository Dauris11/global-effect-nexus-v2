import { CalendarClock, CalendarRange, GanttChartSquare, type LucideIcon } from "@/components/ui/icon";

import { PestanasEnlace } from "@/components/app/pestanas-enlace";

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
    <PestanasEnlace
      etiqueta={etiquetas.gantt}
      actual={actual}
      pestanas={VISTAS.map(({ valor, icono, href }) => ({ clave: valor, href, etiqueta: etiquetas[valor], icono }))}
    />
  );
}
