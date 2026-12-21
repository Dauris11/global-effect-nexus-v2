import { ArrowRightLeft, SquareKanban, LayoutGrid, List } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { enlaceExpedientes, type ConsultaExpedientes, type VistaExpediente } from "@/lib/filtros-expedientes";
import { cn } from "@/lib/utils";

/**
 * Las formas de ver los expedientes, como píldoras dentro de un mismo borde: lista, tarjetas, tablero por etapas y,
 * para quien puede mover, el paso en lote. Al cambiar al tablero o al lote los filtros se sueltan: no aplican ahí.
 */
export async function SelectorVista({ consulta, puedeMover }: { consulta: ConsultaExpedientes; puedeMover: boolean }) {
  const t = await getTranslations("records");
  const opciones: { vista: VistaExpediente; icono: typeof List; texto: string }[] = [
    { vista: "lista", icono: List, texto: t("views.list") },
    { vista: "tarjetas", icono: LayoutGrid, texto: t("views.cards") },
    { vista: "tablero", icono: SquareKanban, texto: t("views.board") },
    ...(puedeMover ? [{ vista: "lote" as const, icono: ArrowRightLeft, texto: t("views.batch") }] : []),
  ];

  return (
    <nav aria-label={t("views.label")} className="inline-flex max-w-full flex-wrap rounded-full border border-linea p-1">
      {opciones.map(({ vista, icono: Icono, texto }) => {
        const activa = consulta.vista === vista;
        const embudo = vista === "tablero" || vista === "lote";
        const href = embudo
          ? enlaceExpedientes({ ...consulta, busqueda: null, estado: null, universidad: null, situacion: null, orden: "nombre" }, { vista })
          : enlaceExpedientes(consulta, { vista, pagina: consulta.pagina });

        return (
          <Link
            key={vista}
            href={href}
            aria-current={activa ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activa ? "bg-primary text-primary-foreground" : "text-tinta-2 hover:text-tinta",
            )}
          >
            <Icono className="size-4" />
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}
