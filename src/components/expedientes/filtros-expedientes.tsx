import { LayoutGrid, List } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { enlaceExpedientes, type ConsultaExpedientes } from "@/lib/filtros-expedientes";
import { cn } from "@/lib/utils";

/** Tarjetas o lista: dos píldoras dentro de un mismo borde. */
export async function SelectorVista({ consulta }: { consulta: ConsultaExpedientes }) {
  const t = await getTranslations("records");
  const opciones = [
    { vista: "tarjetas", icono: LayoutGrid, texto: t("views.cards") },
    { vista: "lista", icono: List, texto: t("views.list") },
  ] as const;

  return (
    <div className="inline-flex rounded-full border border-linea p-1">
      {opciones.map(({ vista, icono: Icono, texto }) => {
        const activa = consulta.vista === vista;

        return (
          <Link
            key={vista}
            href={enlaceExpedientes(consulta, { vista, pagina: consulta.pagina })}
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
    </div>
  );
}
