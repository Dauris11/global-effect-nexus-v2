import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageContainer } from "@/components/app/page-container";
import { StatusBadge } from "@/components/app/status-badge";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { PanelAcademicoReportes } from "@/components/reportes/paneles-reportes";
import { SelectorFiltro } from "@/components/reportes/selector-filtro";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { BANDAS, UMBRAL_BANDA } from "@/lib/notas";
import { AZUL, AZUL_OSCURO, NEUTRO, PELIGRO } from "@/lib/paleta";
import { materiasGestionadas, periodosGestionados, periodosSimples, resumenDeNotas } from "@/server/academico/consultas";
import { cifrasAcademicas } from "@/server/reportes/consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Bandas de nota: una escala (de mejor a peor), no estados; por eso la rampa de marca y el peligro al final.
const COLOR_BANDA = { excelente: AZUL_OSCURO, buena: AZUL, riesgo: NEUTRO, critica: PELIGRO } as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("academico") };
}

/**
 * Reportes › Académico: notas por período (cifras y bandas) y el modo `reporte` de Períodos y Materias. Las
 * clases de 360 tienen su propia sección. Antes se titulaba «Reportes» y repetía la pestaña «Académico».
 */
export default async function ReporteAcademico({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const [{ locale }, { periodo }] = await Promise.all([params, searchParams]);
  await requerirPermiso("academico.leer");
  const periodoId = periodo && UUID.test(periodo) ? periodo : null;

  const [t, tm, tg, td, mensajes, cifras, notas, periodos, periodosLista, materias] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "academic" }),
    getTranslations({ locale, namespace: "reports.academicDoc" }),
    mensajesCliente(["academic", "reports"]),
    cifrasAcademicas(),
    resumenDeNotas({ periodoId, umbrales: UMBRAL_BANDA }),
    periodosGestionados(),
    periodosSimples(),
    materiasGestionadas({ periodoId: null, busqueda: "" }),
  ]);

  const activas = materias.filter((m) => m.estado === "activa");
  const cuenta = new Map<string, number>();
  for (const m of activas) cuenta.set(m.profesor_nombre ?? tg("subjects.chartNoTeacher"), (cuenta.get(m.profesor_nombre ?? tg("subjects.chartNoTeacher")) ?? 0) + 1);
  const porDocente = [...cuenta.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte
        titulo={tm("academico")}
        intro={t("intro.academico")}
        secondaryActions={
          <Suspense fallback={null}>
            <SelectorFiltro
              parametro="periodo"
              etiqueta={t("academic.term")}
              todos={t("academic.allTerms")}
              valor={periodoId ?? ""}
              opciones={periodosLista.map((p) => ({ valor: p.id, nombre: p.nombre }))}
            />
          </Suspense>
        }
      />

      <CifrasReporte
        cifras={[
          { etiqueta: t("academic.stats.grades"), valor: notas.total },
          { etiqueta: t("academic.stats.average"), valor: notas.promedio === null ? "—" : notas.promedio.toFixed(1) },
          { etiqueta: t("academic.stats.passed"), valor: notas.aprobadas },
          { etiqueta: t("academic.stats.failed"), valor: notas.total - notas.aprobadas },
        ]}
      />

      <NextIntlClientProvider messages={mensajes}>
        <PanelAcademicoReportes
          bandas={BANDAS.map((banda) => ({ nombre: tg(`gradeBand.${banda}` as never), valor: notas[banda], color: COLOR_BANDA[banda] }))}
        />
      </NextIntlClientProvider>

      {/* Períodos y materias, antes como tableros de gestión en modo reporte, ahora como tablas (dic 2026). */}
      <CifrasReporte
        titulo={td("periodos")}
        cifras={[
          { etiqueta: tg("terms.stats.total"), valor: periodos.length },
          { etiqueta: tg("terms.stats.active"), valor: periodos.filter((p) => p.estado === "activo").length },
          { etiqueta: tg("terms.stats.planned"), valor: periodos.filter((p) => p.estado === "planificado").length },
          { etiqueta: tg("terms.stats.done"), valor: periodos.filter((p) => p.estado === "completado").length },
        ]}
      />
      <TablaReporte
        titulo={tg("terms.chartEnrollmentsTitle")}
        vacio={tg("terms.chartEmpty")}
        columnas={[{ etiqueta: td("periodo") }, { etiqueta: td("estado") }, { etiqueta: td("inscripciones"), numero: true }]}
        filas={periodos.map((p) => [p.nombre, <StatusBadge key={p.id} status={p.estado} label={tg(`termStatus.${p.estado}` as never)} />, p.inscripciones + p.inscripciones_360])}
        exportar={periodos.map((p) => [p.nombre, tg(`termStatus.${p.estado}` as never), p.inscripciones + p.inscripciones_360])}
      />
      <CifrasReporte
        titulo={td("materias")}
        cifras={[
          { etiqueta: tg("subjects.stats.total"), valor: materias.length },
          { etiqueta: tg("subjects.stats.active"), valor: activas.length },
          { etiqueta: tg("subjects.stats.credits"), valor: activas.reduce((n, m) => n + m.creditos, 0) },
          { etiqueta: tg("subjects.chartWithTeacher"), valor: activas.filter((m) => Boolean(m.profesor_usuario_id || m.profesor_nombre)).length },
          { etiqueta: tg("subjects.chartNoTeacher"), valor: activas.filter((m) => !m.profesor_usuario_id && !m.profesor_nombre).length },
          { etiqueta: tg("subjects.chartInactive"), valor: materias.length - activas.length },
        ]}
      />
      <TablaReporte
        titulo={tg("subjects.chartTeachersTitle")}
        vacio={tg("subjects.chartEmpty")}
        columnas={[{ etiqueta: td("docente") }, { etiqueta: td("cantidad"), numero: true }]}
        filas={porDocente}
      />

      <CifrasReporte
        cifras={[
          { etiqueta: t("academic.stats.students"), valor: cifras.estudiantes },
          { etiqueta: t("academic.stats.subjects"), valor: cifras.materias },
        ]}
      />
    </PageContainer>
  );
}
