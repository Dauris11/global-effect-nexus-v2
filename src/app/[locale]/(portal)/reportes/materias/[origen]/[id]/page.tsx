import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { TablaAsistenciaMateria } from "@/components/reportes/materias-periodo";
import { BarChart3, CalendarCheck, GraduationCap, Users } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import { requerirAcademicoDelEquipo } from "@/lib/auth";
import { NOTA_APROBADA } from "@/lib/notas";
import { detalleMateriaPeriodo, docenteDelReporte, type OrigenReporte } from "@/server/reportes/materias";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORIGENES: readonly OrigenReporte[] = ["universidad", "g360"];

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("materias") };
}

/** Una materia en un período: la lista con nota, asistencia y la marca de cada día de clase. */
export default async function DetalleReporteMateria({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; origen: string; id: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const [{ locale, origen, id }, { periodo }] = await Promise.all([params, searchParams]);
  const usuario = await requerirAcademicoDelEquipo();

  if (!ORIGENES.includes(origen as OrigenReporte) || !UUID.test(id) || !periodo || !UUID.test(periodo)) notFound();

  const detalle = await detalleMateriaPeriodo(origen as OrigenReporte, id, periodo, docenteDelReporte(usuario));

  if (!detalle) notFound();

  const [t, tm] = await Promise.all([
    getTranslations({ locale, namespace: "reports.materias" }),
    getTranslations({ locale, namespace: "reports.menu" }),
  ]);

  const activos = detalle.estudiantes.filter((e) => e.estado !== "retirada");
  const notas = activos.flatMap((e) => (e.nota === null ? [] : [e.nota]));
  const asist = activos.flatMap((e) => (e.asistencia === null ? [] : [e.asistencia]));
  const promedio = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={detalle.materia}
        subtitle={[detalle.periodo, t(`origen.${detalle.origen}`), detalle.docente].filter(Boolean).join(" · ")}
        breadcrumb={[{ etiqueta: tm("materias"), href: "/reportes/materias" }, { etiqueta: detalle.materia }]}
        secondaryActions={
          docenteDelReporte(usuario) ? undefined : (
            <MenuExportar
              documentos={[{ tipo: "asistencia-materia", etiqueta: t("exportarLista"), params: { origen: detalle.origen, materia: id, periodo } }]}
            />
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard valor={activos.length} etiqueta={t("kpi.inscritos")} icono={Users} />
        <StatCard valor={notas.length ? promedio(notas).toFixed(1) : "—"} etiqueta={t("kpi.promedio")} icono={BarChart3} acento />
        <StatCard
          valor={notas.length ? `${notas.filter((n) => n >= NOTA_APROBADA).length}/${notas.length}` : "—"}
          etiqueta={t("col.aprobados")}
          icono={GraduationCap}
        />
        <StatCard
          valor={asist.length ? `${Math.round(promedio(asist))}%` : "—"}
          etiqueta={t("kpi.asistenciaDias", { n: detalle.sesiones.length })}
          icono={CalendarCheck}
        />
      </div>

      {detalle.estudiantes.length === 0 ? (
        <EmptyState icon={Users} title={t("sinEstudiantes")} readOnly />
      ) : (
        <TablaAsistenciaMateria detalle={detalle} idioma={locale} />
      )}
    </PageContainer>
  );
}
