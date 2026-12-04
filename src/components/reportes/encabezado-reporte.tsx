import { getLocale, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";

/**
 * Encabezado común de cada reporte (ronda 4): el mismo `PageHeader`, con la introducción en una línea y en
 * lenguaje simple, y cuándo se calcularon las cifras (hora de la Fundación, no la del servidor en UTC).
 */
export async function EncabezadoReporte({
  titulo,
  intro,
  primaryAction,
  secondaryActions,
}: {
  titulo: string;
  intro?: string;
  primaryAction?: React.ReactNode;
  secondaryActions?: React.ReactNode;
}) {
  const [t, idioma] = await Promise.all([getTranslations("reports"), getLocale()]);
  const hora = new Intl.DateTimeFormat(idioma, { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit" }).format(new Date());

  return (
    <PageHeader
      title={titulo}
      subtitle={
        <>
          {intro}
          <span className="text-meta mt-0.5 block">{t("updatedAt", { hora })}</span>
        </>
      }
      primaryAction={primaryAction}
      secondaryActions={secondaryActions}
    />
  );
}
