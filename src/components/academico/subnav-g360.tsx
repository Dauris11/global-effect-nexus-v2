import { BookOpenCheck, ClipboardCheck, Library, type LucideIcon } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const SECCIONES: { clave: "classes" | "prematricula" | "subjects"; href: string; icono: LucideIcon }[] = [
  { clave: "classes", href: "/academico/global-effect-360", icono: BookOpenCheck },
  { clave: "prematricula", href: "/academico/global-effect-360/prematricula", icono: ClipboardCheck },
  { clave: "subjects", href: "/academico/global-effect-360/materias", icono: Library },
];

/**
 * Clases · Prematrícula · Materias: lo de Global Effect 360 (y los cursos técnicos) en un solo sitio, debajo de
 * la pestaña del módulo Académico. Son enlaces: cada sección es su pantalla y su URL.
 */
export async function SubnavG360({ actual }: { actual: "classes" | "prematricula" | "subjects" }) {
  const t = await getTranslations("nav.tab");

  return (
    <nav aria-label={t("g360")} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-linea bg-card p-1">
      {SECCIONES.map(({ clave, href, icono: Icono }) => (
        <Link
          key={clave}
          href={href}
          aria-current={actual === clave ? "page" : undefined}
          className={cn(
            "text-label inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[8px] px-3 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            actual === clave ? "bg-marca-500 text-white" : "text-tinta-2 hover:bg-muted hover:text-tinta",
          )}
        >
          <Icono aria-hidden className="size-4" />
          {t(clave)}
        </Link>
      ))}
    </nav>
  );
}
