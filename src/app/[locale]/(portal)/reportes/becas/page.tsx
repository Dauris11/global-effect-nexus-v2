import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { StatusBadge } from "@/components/app/status-badge";
import { EncabezadoPeriodo, etiquetaClave } from "@/components/reportes/encabezado-periodo";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Info } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { clavesDelPeriodo, leerPeriodo } from "@/lib/periodo-reporte";
import { becadosPorEstado, movimientosDeBeca, type Movimiento } from "@/server/reportes/becas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("becas") };
}

/** El estado de expediente que representa cada movimiento: su color y su insignia salen de ahí. */
const ESTADO_DEL_MOVIMIENTO: Record<Movimiento["tipo"], string> = {
  ingreso: "activo",
  reactivado: "activo",
  suspendido: "suspendido",
  graduado: "graduado",
  salida: "inactivo",
};

/** Reportes › Ingresos y salidas: los movimientos de la beca en un período. Pide `expedientes.leer`. */
export default async function ReporteBecas({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string; fecha?: string }>;
}) {
  const [{ locale }, filtros] = await Promise.all([params, searchParams]);

  await requerirPermiso("expedientes.leer");

  const hoy = claveDia();
  const p = leerPeriodo(filtros, hoy);
  const [t, tm, ti, te, movimientos, porEstado] = await Promise.all([
    getTranslations({ locale, namespace: "reports.becas" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "reports.intro" }),
    getTranslations({ locale, namespace: "estados" }),
    movimientosDeBeca(p),
    becadosPorEstado(),
  ]);
  const cuantos = (tipo: Movimiento["tipo"]) => movimientos.filter((m) => m.tipo === tipo).length;
  const largo = p.agrupar === "mes" ? 7 : 10;
  const serie =
    p.tipo === "dia"
      ? []
      : clavesDelPeriodo(p).map((c) => {
          const delDia = movimientos.filter((m) => m.fecha.slice(0, largo) === c);

          return {
            nombre: etiquetaClave(c, locale, p.tipo),
            ingreso: delDia.filter((m) => m.tipo === "ingreso").length,
            suspendido: delDia.filter((m) => m.tipo === "suspendido").length,
            graduado: delDia.filter((m) => m.tipo === "graduado").length,
            salida: delDia.filter((m) => m.tipo === "salida").length,
          };
        });
  const fecha = (f: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${f}T00:00:00Z`));

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("becas")} intro={ti("becas")} />
      <EncabezadoPeriodo periodo={p} hoy={hoy} />

      <CifrasReporte
        cifras={[
          { etiqueta: t("ingresos"), valor: cuantos("ingreso") },
          { etiqueta: t("suspendidos"), valor: cuantos("suspendido") },
          { etiqueta: t("graduados"), valor: cuantos("graduado") },
          { etiqueta: t("salidas"), valor: cuantos("salida") },
          { etiqueta: t("reactivados"), valor: cuantos("reactivado") },
        ]}
      />

      <p className="text-label flex items-start gap-2 rounded-control bg-marca-50 px-3 py-2 text-marca-700">
        <Info className="mt-0.5 size-4 shrink-0" />
        {t("aviso")}
      </p>

      <TablaReporte
        titulo={t("hoy")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("estado") }, { etiqueta: t("total"), numero: true }]}
        filas={porEstado.map((e) => [<StatusBadge key={e.estado} status={e.estado} />, e.total])}
        exportar={porEstado.map((e) => [te(e.estado as never), e.total])}
      />
      {serie.length > 0 && (
        <TablaReporte
          titulo={t("tendencia")}
          vacio={t("vacio")}
          columnas={[{ etiqueta: t("fecha") }, ...(["ingreso", "suspendido", "graduado", "salida"] as const).map((k) => ({ etiqueta: t(`tipos.${k}`), numero: true }))]}
          filas={serie.map((f) => [f.nombre, f.ingreso, f.suspendido, f.graduado, f.salida])}
        />
      )}

      <TablaReporte
        titulo={t("lista")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("fecha") }, { etiqueta: t("estudiante") }, { etiqueta: t("movimiento") }, { etiqueta: t("motivo") }]}
        filas={movimientos.map((m) => [
          fecha(m.fecha),
          <Link key={m.estudiante_id} href={`/estudiantes/expedientes/${m.estudiante_id}`} className="font-medium text-marca-700 hover:underline">
            {m.nombre}
          </Link>,
          <StatusBadge key={`${m.estudiante_id}-${m.tipo}`} status={ESTADO_DEL_MOVIMIENTO[m.tipo]} label={t(`tipos.${m.tipo}`)} />,
          m.motivo ?? "—",
        ])}
        exportar={movimientos.map((m) => [fecha(m.fecha), m.nombre, t(`tipos.${m.tipo}`), m.motivo ?? ""])}
      />
    </PageContainer>
  );
}
