import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Link } from "@/i18n/navigation";
import { SelectorFiltro } from "@/components/reportes/selector-filtro";
import { requerirAcademicoDelEquipo } from "@/lib/auth";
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
const nota = (v: number | null) => (v === null ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(1));

export default async function ReporteMaterias({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const [{ locale }, { periodo }] = await Promise.all([params, searchParams]);
  const usuario = await requerirAcademicoDelEquipo();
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
          </>
        }
      />

      <CifrasReporte
        cifras={[
          { etiqueta: t("kpi.clases"), valor: filas.length },
          { etiqueta: t("kpi.inscritos"), valor: inscritos },
          { etiqueta: t("kpi.promedio"), valor: conNota ? (sumaNotas / conNota).toFixed(1) : "—" },
          { etiqueta: t("kpi.asistencia"), valor: asistencia === null ? "—" : `${asistencia}%` },
        ]}
      />

      {/* Cada fila lleva al detalle de la materia (lista de estudiantes y asistencia por día). */}
      <TablaReporte
        titulo={tm("materias")}
        vacio={t("vacioDetalle")}
        columnas={[
          { etiqueta: t("col.materia") },
          { etiqueta: t("col.periodo") },
          { etiqueta: t("col.docente") },
          { etiqueta: t("col.inscritos"), numero: true },
          { etiqueta: t("col.promedio"), numero: true },
          { etiqueta: t("col.aprobados"), numero: true },
          { etiqueta: t("col.sesiones"), numero: true },
          { etiqueta: t("col.asistencia"), numero: true },
        ]}
        filas={filas.map((f) => [
          <Link key={`${f.origen}-${f.materiaId}-${f.periodoId}`} href={{ pathname: `/reportes/materias/${f.origen}/${f.materiaId}`, query: { periodo: f.periodoId } }} className="font-medium text-marca-700 hover:underline">
            {f.materia} <span className="text-meta">· {t(`origen.${f.origen}`)}</span>
          </Link>,
          f.periodo,
          f.docente ?? "—",
          f.inscritos,
          nota(f.promedio),
          f.conNota ? `${f.aprobados}/${f.conNota}` : "—",
          f.sesiones,
          f.asistencia === null ? "—" : `${f.asistencia}%`,
        ])}
        exportar={filas.map((f) => [`${f.materia} · ${t(`origen.${f.origen}`)}`, f.periodo, f.docente ?? "", f.inscritos, nota(f.promedio), f.conNota ? `${f.aprobados}/${f.conNota}` : "", f.sesiones, f.asistencia === null ? "" : `${f.asistencia}%`])}
      />
    </PageContainer>
  );
}
