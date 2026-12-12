import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { StatusBadge } from "@/components/app/status-badge";
import { EncabezadoPeriodo } from "@/components/reportes/encabezado-periodo";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { BookOpen, CalendarCheck, HeartHandshake } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { leerPeriodo } from "@/lib/periodo-reporte";
import { clasesYServiciosPorEstudiante } from "@/server/reportes/becas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("clasesServicios") };
}

/**
 * Reportes › Clases y servicios: por estudiante, lo que cursa y lo que cumple en el período.
 * Pide `expedientes.leer`; no enseña notas ni costos, solo conteos y asistencia.
 */
export default async function ReporteClasesYServicios({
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
  const [t, tm, ti, te, filas] = await Promise.all([
    getTranslations({ locale, namespace: "reports.clasesServicios" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "reports.intro" }),
    getTranslations({ locale, namespace: "estados" }),
    clasesYServiciosPorEstudiante(p),
  ]);
  const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : t("sinDato"));
  const sesiones = filas.reduce((n, f) => n + f.sesiones360, 0);
  const presentes = filas.reduce((n, f) => n + f.asistencias360, 0);
  const conServicio = filas.filter((f) => f.mesesServicio > 0);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("clasesServicios")} intro={ti("clasesServicios")} />
      <EncabezadoPeriodo periodo={p} hoy={hoy} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard valor={filas.filter((f) => f.materias > 0).length} etiqueta={t("conMaterias")} icono={BookOpen} />
        <StatCard valor={pct(presentes, sesiones)} etiqueta={t("promedioAsistencia")} icono={CalendarCheck} acento />
        <StatCard
          valor={pct(conServicio.filter((f) => f.mesesConServicio === f.mesesServicio).length, conServicio.length)}
          etiqueta={t("cumplenServicio")}
          icono={HeartHandshake}
        />
      </div>

      <TablaReporte
        titulo={tm("clasesServicios")}
        vacio={t("vacio")}
        columnas={[
          { etiqueta: t("estudiante") },
          { etiqueta: t("estado") },
          { etiqueta: t("materias"), numero: true },
          { etiqueta: t("clases360"), numero: true },
          { etiqueta: t("asistencia"), numero: true },
          { etiqueta: t("servicio"), numero: true },
          { etiqueta: t("reuniones"), numero: true },
        ]}
        filas={filas.map((f) => [
          <Link key={f.id} href={`/estudiantes/expedientes/${f.id}`} className="font-medium text-marca-700 hover:underline">
            {f.nombre}
          </Link>,
          <StatusBadge key={`${f.id}-e`} status={f.estado} />,
          f.materias,
          f.clases360,
          f.sesiones360 > 0 ? `${pct(f.asistencias360, f.sesiones360)} (${f.asistencias360}/${f.sesiones360})` : t("sinDato"),
          f.mesesServicio > 0 ? t("conServicio", { n: f.mesesConServicio, total: f.mesesServicio }) : t("sinDato"),
          f.mesesServicio > 0 ? f.reuniones : t("sinDato"),
        ])}
        exportar={filas.map((f) => [
          f.nombre,
          te(f.estado as never),
          f.materias,
          f.clases360,
          f.sesiones360 > 0 ? `${pct(f.asistencias360, f.sesiones360)} (${f.asistencias360}/${f.sesiones360})` : t("sinDato"),
          f.mesesServicio > 0 ? t("conServicio", { n: f.mesesConServicio, total: f.mesesServicio }) : t("sinDato"),
          f.mesesServicio > 0 ? f.reuniones : t("sinDato"),
        ])}
      />
    </PageContainer>
  );
}
