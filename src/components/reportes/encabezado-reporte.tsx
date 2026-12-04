import { getLocale, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import type { TipoExportacion } from "@/lib/exportar";

/**
 * Encabezado común de cada reporte (ronda 4): el mismo `PageHeader`, con la introducción en una línea y en
 * lenguaje simple, y cuándo se calcularon las cifras (hora de la Fundación, no la del servidor en UTC).
 */
export async function EncabezadoReporte({
  titulo,
  intro,
  primaryAction,
  secondaryActions,
  exportar,
}: {
  titulo: string;
  intro?: string;
  primaryAction?: React.ReactNode;
  secondaryActions?: React.ReactNode;
  /** El documento del reporte (`server/exportar/documentos/reportes.ts`): PDF para imprimir, Word, Excel y CSV. */
  exportar?: TipoExportacion;
}) {
  const [t, tx, idioma] = await Promise.all([getTranslations("reports"), getTranslations("export.docs"), getLocale()]);
  const etiquetas: Partial<Record<TipoExportacion, string>> = {
    "reporte-estudiantes": tx("reportStudents"),
    "reporte-patrocinadores": tx("reportSponsors"),
    "reporte-operaciones": tx("reportOperations"),
  };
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
      secondaryActions={
        exportar || secondaryActions ? (
          <>
            {secondaryActions}
            {exportar && <MenuExportar documentos={[{ tipo: exportar, etiqueta: etiquetas[exportar] ?? titulo }]} />}
          </>
        ) : undefined
      }
    />
  );
}
