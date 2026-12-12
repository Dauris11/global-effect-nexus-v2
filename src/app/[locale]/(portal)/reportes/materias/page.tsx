import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaMateriasPeriodo } from "@/components/reportes/materias-periodo";
import { SelectorFiltro } from "@/components/reportes/selector-filtro";
import { BarChart3, BookOpenCheck, CalendarCheck, Library, Users } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import { requerirPermiso } from "@/lib/auth";
import { periodosSimples } from "@/server/academico/consultas";
import { docenteDelReporte, materiasPorPeriodo } from "@/server/reportes/materias";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("materias") };
}

/**
 * Reportes › Materias: cada materia (universitaria o de 360) en cada período, con inscritos, notas y asistencia.
 * Lo cursado en un período se queda en ese período aunque la materia cambie de período después.
 */
export default async function ReporteMaterias({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const [{ locale }, { periodo }] = await Promise.all([params, searchParams]);
  const usuario = await requerirPermiso("academico.leer");
  const periodoId = periodo && UUID.test(periodo) ? periodo : null;

  const [t, tm, filas, periodos] = await Promise.all([
    getTranslations({ locale, namespace: "reports.materias" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    materiasPorPeriodo({ periodoId, docenteId: docenteDelReporte(usuario) }),
    periodosSimples(),
  ]);

  const inscritos = filas.reduce((s, f) => s + f.inscritos, 0);
  const conNota = filas.reduce((s, f) => s + f.conNota, 0);
  const sumaNotas = filas.reduce((s, f) => s + (f.promedio ?? 0) * f.conNota, 0);
  const conAsistencia = filas.filter((f) => f.asistencia !== null);
  const asistencia = conAsistencia.length
    ? Math.round(conAsistencia.reduce((s, f) => s + (f.asistencia ?? 0), 0) / conAsistencia.length)
    : null;

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte
        titulo={tm("materias")}
        intro={t("intro")}
        secondaryActions={
          <>
            <Suspense fallback={null}>
              <SelectorFiltro
                parametro="periodo"
                etiqueta={t("col.periodo")}
                todos={t("todosLosPeriodos")}
                valor={periodoId ?? ""}
                opciones={periodos.map((p) => ({ valor: p.id, nombre: p.nombre }))}
              />
            </Suspense>
            {!docenteDelReporte(usuario) && (
              <MenuExportar documentos={[{ tipo: "reporte-materias", etiqueta: tm("materias"), params: periodoId ? { periodo: periodoId } : {} }]} />
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard valor={filas.length} etiqueta={t("kpi.clases")} icono={Library} />
        <StatCard valor={inscritos} etiqueta={t("kpi.inscritos")} icono={Users} />
        <StatCard valor={conNota ? (sumaNotas / conNota).toFixed(1) : "—"} etiqueta={t("kpi.promedio")} icono={BarChart3} acento />
        <StatCard valor={asistencia === null ? "—" : `${asistencia}%`} etiqueta={t("kpi.asistencia")} icono={CalendarCheck} />
      </div>

      {filas.length === 0 ? (
        <EmptyState icon={BookOpenCheck} title={t("vacio")} description={t("vacioDetalle")} readOnly />
      ) : (
        <TablaMateriasPeriodo filas={filas} />
      )}
    </PageContainer>
  );
}
