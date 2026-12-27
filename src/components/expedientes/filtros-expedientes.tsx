import { ArrowRightLeft, SquareKanban, LayoutGrid, List } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { enlaceExpedientes, type ConsultaExpedientes, type VistaExpediente } from "@/lib/filtros-expedientes";
import { cn } from "@/lib/utils";

/**
 * Las formas de ver los expedientes, como píldoras dentro de un mismo borde: lista, tarjetas, tablero por etapas y,
 * para quien puede mover, el paso en lote. Al cambiar al tablero o al lote los filtros se sueltan: no aplican ahí.
 */
export async function SelectorVista({
  consulta,
  puedeMover,
  compacto = false,
}: {
  consulta: ConsultaExpedientes;
  puedeMover: boolean;
  /** En el teléfono solo iconos: comparte la fila con «Ordenar por». */
  compacto?: boolean;
}) {
  const t = await getTranslations("records");
  const opciones: { vista: VistaExpediente; icono: typeof List; texto: string }[] = [
    { vista: "lista", icono: List, texto: t("views.list") },
    { vista: "tarjetas", icono: LayoutGrid, texto: t("views.cards") },
    { vista: "tablero", icono: SquareKanban, texto: t("views.board") },
    ...(puedeMover ? [{ vista: "lote" as const, icono: ArrowRightLeft, texto: t("views.batch") }] : []),
  ];

  return (
    <nav aria-label={t("views.label")} className="inline-flex max-w-full shrink-0 rounded-full border border-linea p-1">
      {opciones.map(({ vista, icono: Icono, texto }) => {
        const activa = consulta.vista === vista;
        const embudo = vista === "tablero" || vista === "lote";
        const href = embudo
          ? enlaceExpedientes({ ...consulta, busqueda: null, estado: null, universidad: null, situacion: null, profesor: null, liceo: null, orden: "nombre" }, { vista })
          : enlaceExpedientes(consulta, { vista, pagina: consulta.pagina });

        return (
          <Link
            key={vista}
            href={href}
            aria-current={activa ? "page" : undefined}
            title={texto}
            className={cn(
              // 44 px en el teléfono (dedo), 36 en escritorio. Las cuatro etiquetas no caben en 375 px: allí solo se lee
              // la activa y las demás quedan como icono (con su nombre para lectores de pantalla y al pasar el ratón).
              "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:min-w-0",
              compacto && "max-sm:min-h-9 max-sm:min-w-10 max-sm:px-2",
              activa ? "bg-primary text-primary-foreground" : "text-tinta-2 hover:text-tinta",
            )}
          >
            <Icono aria-hidden className="size-4" />
            <span className={cn((!activa || compacto) && "max-sm:sr-only")}>{texto}</span>
          </Link>
        );
      })}
    </nav>
  );
}
