import { BookOpenCheck, ClipboardCheck, Library, type LucideIcon } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PestanasEnlace } from "@/components/app/pestanas-enlace";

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
    <PestanasEnlace
      etiqueta={t("g360")}
      actual={actual}
      pestanas={SECCIONES.map(({ clave, href, icono }) => ({ clave, href, etiqueta: t(clave), icono }))}
    />
  );
}
