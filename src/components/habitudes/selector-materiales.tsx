import { GraduationCap, Presentation, type LucideIcon } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PestanasEnlace } from "@/components/app/pestanas-enlace";

export type SeccionMateriales = "habitudes" | "academias";

const ICONOS: Record<SeccionMateriales, LucideIcon> = { habitudes: Presentation, academias: GraduationCap };

/**
 * Habitudes · Academias, como pestañas estándar (ronda 4; antes, píldora rellena). Solo aparecen las secciones que la persona puede ver (por eso «por rol»): el
 * profesor de Habitudes no tiene `academico.leer` y no ve los libros de la Academia.
 */
export async function SelectorMateriales({ actual, secciones }: { actual: SeccionMateriales; secciones: readonly SeccionMateriales[] }) {
  const t = await getTranslations("materialesUnificados");

  if (secciones.length < 2) return null;

  return (
    <PestanasEnlace
      etiqueta={t("titulo")}
      actual={actual}
      pestanas={secciones.map((s) => ({ clave: s, href: `/habitudes/materiales?ver=${s}`, etiqueta: t(s), icono: ICONOS[s] }))}
    />
  );
}
