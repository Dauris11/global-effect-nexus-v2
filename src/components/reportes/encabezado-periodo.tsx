import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import type { Periodo } from "@/lib/periodo-reporte";
import { FiltroPeriodo } from "./filtro-periodo";

/** Fila bajo el encabezado de un reporte por período: el filtro y el rango que se está mirando. */
export async function EncabezadoPeriodo({ periodo, hoy }: { periodo: Periodo; hoy: string }) {
  const [t, idioma] = await Promise.all([getTranslations("reports.periodo"), getLocale()]);
  const fecha = (f: string) => new Intl.DateTimeFormat(idioma, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${f}T00:00:00Z`));
  const ultimo = new Date(`${periodo.hasta}T00:00:00Z`);

  ultimo.setUTCDate(ultimo.getUTCDate() - 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Suspense fallback={null}>
        <FiltroPeriodo
          hoy={hoy}
          etiqueta={t("label")}
          textos={{ dia: t("dia"), semana: t("semana"), mes: t("mes"), anio: t("anio"), anterior: t("anterior"), siguiente: t("siguiente"), fecha: t("fecha") }}
        />
      </Suspense>
      <p data-periodo-reporte className="text-label font-semibold text-tinta-2">{t("rango", { desde: fecha(periodo.desde), hasta: fecha(ultimo.toISOString().slice(0, 10)) })}</p>
    </div>
  );
}

/**
 * Etiqueta corta de una clave de tendencia, para que 30 días quepan en el eje: en un mes solo
 * el número del día, en una semana el día abreviado («lun 10») y en un año el mes («nov»).
 */
export function etiquetaClave(clave: string, idioma: string, tipo: Periodo["tipo"]): string {
  if (clave.length === 7) return new Intl.DateTimeFormat(idioma, { month: "short", timeZone: "UTC" }).format(new Date(`${clave}-01T00:00:00Z`));
  if (tipo === "mes") return String(Number(clave.slice(8)));

  return new Intl.DateTimeFormat(idioma, { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${clave}T00:00:00Z`));
}
