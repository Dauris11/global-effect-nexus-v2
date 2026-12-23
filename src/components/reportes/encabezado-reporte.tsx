import { getLocale, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { CalendarClock } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { BarraExportarReporte } from "@/components/reportes/barra-exportar-reporte";

/**
 * Encabezado común de cada reporte (ronda 4; dic 2026, el reporte como documento): el `PageHeader` con la
 * introducción en una línea y cuándo se calcularon las cifras (hora de la Fundación, no la del servidor en UTC), y
 * debajo UNA barra con cada formato a la vista (PDF, Excel, Word, CSV e Imprimir) que exporta el reporte entero.
 * Ya no hay un «Exportar» por tabla ni un menú de documento aparte: era el mismo contenido por dos caminos.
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
  const [t, td, idioma] = await Promise.all([getTranslations("reports"), getTranslations("reports.doc"), getLocale()]);
  const hora = new Intl.DateTimeFormat(idioma, { timeZone: "America/Santo_Domingo", hour: "numeric", minute: "2-digit" }).format(new Date());

  return (
    <div className="space-y-4">
      <PageHeader
        title={titulo}
        subtitle={
          <>
            {intro}
            <span className="text-meta mt-0.5 block">
              {td("fundacion")} · {t("updatedAt", { hora })}
            </span>
          </>
        }
        primaryAction={primaryAction}
        secondaryActions={secondaryActions}
      />
      <div className="no-imprimir rounded-card border border-linea bg-card px-4 py-3">
        <BarraExportarReporte titulo={titulo} />
        <Link href="/reportes/envios" className="text-label mt-2 inline-flex min-h-9 items-center gap-1.5 font-semibold text-marca-700 underline-offset-4 hover:underline pointer-coarse:min-h-11">
          <CalendarClock aria-hidden className="size-4" />
          {t("envios.enlace")}
        </Link>
      </div>
    </div>
  );
}
