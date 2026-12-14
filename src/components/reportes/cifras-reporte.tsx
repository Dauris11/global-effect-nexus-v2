import { getTranslations } from "next-intl/server";

import { TablaReporte, type DesgloseFila } from "@/components/reportes/tabla-reporte";
import type { ClaveDesglose } from "@/server/reportes/desglose";

export type CifraReporte = { etiqueta: string; valor: string | number; desglose?: ClaveDesglose };

/**
 * Las cifras clave de un reporte como su primera tabla, «Resumen» (Concepto | Cantidad), en lugar de una fila de
 * tarjetas (dic 2026). Así se leen como un informe y salen en el PDF, el Excel y el Word junto con lo demás. Una cifra
 * con `desglose` (y distinta de cero) abre la lista de lo que cuenta.
 */
export async function CifrasReporte({ cifras, titulo }: { cifras: readonly CifraReporte[]; titulo?: string }) {
  const t = await getTranslations("reports.doc");
  const desgloses: DesgloseFila[] = cifras.map((c) => (c.desglose && c.valor !== 0 ? { clave: c.desglose, titulo: c.etiqueta } : null));

  return (
    <TablaReporte
      titulo={titulo ?? t("resumen")}
      vacio={t("sinDatos")}
      columnas={[{ etiqueta: t("concepto") }, { etiqueta: t("cantidad"), numero: true }]}
      filas={cifras.map((c) => [c.etiqueta, c.valor])}
      desgloses={desgloses}
    />
  );
}
