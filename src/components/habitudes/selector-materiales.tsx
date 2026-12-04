import { GraduationCap, Presentation, type LucideIcon } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type SeccionMateriales = "habitudes" | "academias";

const ICONOS: Record<SeccionMateriales, LucideIcon> = { habitudes: Presentation, academias: GraduationCap };

/**
 * Habitudes · Academias. Solo aparecen las secciones que la persona puede ver (por eso «por rol»): el
 * profesor de Habitudes no tiene `academico.leer` y no ve los libros de la Academia.
 */
export async function SelectorMateriales({ actual, secciones }: { actual: SeccionMateriales; secciones: readonly SeccionMateriales[] }) {
  const t = await getTranslations("materialesUnificados");

  if (secciones.length < 2) return null;

  return (
    <nav aria-label={t("titulo")} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-linea bg-card p-1">
      {secciones.map((s) => {
        const Icono = ICONOS[s];

        return (
          <Link
            key={s}
            href={`/habitudes/materiales?ver=${s}`}
            aria-current={actual === s ? "page" : undefined}
            className={cn(
              "text-label inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[8px] px-3 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              actual === s ? "bg-marca-500 text-white" : "text-tinta-2 hover:bg-muted hover:text-tinta",
            )}
          >
            <Icono aria-hidden className="size-4" />
            {t(s)}
          </Link>
        );
      })}
    </nav>
  );
}
