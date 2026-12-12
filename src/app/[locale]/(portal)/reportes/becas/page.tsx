import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { StatusBadge } from "@/components/app/status-badge";
import { EncabezadoPeriodo, etiquetaClave } from "@/components/reportes/encabezado-periodo";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GraficoBarras } from "@/components/ui/grafico";
import { GraduationCap, Info, LogOut, PauseCircle, RotateCcw, UserRoundPlus } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { clavesDelPeriodo, leerPeriodo } from "@/lib/periodo-reporte";
import { colorDeEstado } from "@/lib/status-map";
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard valor={cuantos("ingreso")} etiqueta={t("ingresos")} icono={UserRoundPlus} acento />
        <StatCard valor={cuantos("suspendido")} etiqueta={t("suspendidos")} icono={PauseCircle} />
        <StatCard valor={cuantos("graduado")} etiqueta={t("graduados")} icono={GraduationCap} />
        <StatCard valor={cuantos("salida")} etiqueta={t("salidas")} icono={LogOut} />
        <StatCard valor={cuantos("reactivado")} etiqueta={t("reactivados")} icono={RotateCcw} />
      </div>

      <p className="text-label flex items-start gap-2 rounded-control bg-marca-50 px-3 py-2 text-marca-700">
        <Info className="mt-0.5 size-4 shrink-0" />
        {t("aviso")}
      </p>

      {/* Tabla primero (dic 2026); la tendencia por mes va debajo como apoyo. */}
      <TablaReporte
        titulo={t("hoy")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("estado") }, { etiqueta: t("total"), numero: true }]}
        filas={porEstado.map((e) => [<StatusBadge key={e.estado} status={e.estado} />, e.total])}
        exportar={porEstado.map((e) => [te(e.estado as never), e.total])}
      />
      {serie.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{t("tendencia")}</CardTitle>
          </CardHeader>
          <CardContent>
            {/* Las series SON estados: cada una con el color de su estado (regla 1, ronda 4) y con leyenda. */}
            <GraficoBarras
              datos={serie}
              claveX="nombre"
              series={(["ingreso", "suspendido", "graduado", "salida"] as const).map((k) => ({ clave: k, nombre: t(`tipos.${k}`), color: colorDeEstado(ESTADO_DEL_MOVIMIENTO[k]) }))}
              etiqueta={t("tendencia")}
              vacio={t("vacio")}
            />
          </CardContent>
        </Card>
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
