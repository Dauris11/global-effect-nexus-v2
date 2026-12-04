import type { Metadata } from "next";
import { BarChart3, GraduationCap, Library, ShieldAlert, Star, Users } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { GestionMaterias } from "@/components/academico/gestion-materias";
import { GestionPeriodos } from "@/components/academico/gestion-periodos";
import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { PanelAcademicoReportes } from "@/components/reportes/paneles-reportes";
import { SelectorFiltro } from "@/components/reportes/selector-filtro";
import { StatCard } from "@/components/ui/stat-card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { BANDAS, UMBRAL_BANDA } from "@/lib/notas";
import { AZUL, AZUL_OSCURO, NEUTRO, PELIGRO } from "@/lib/paleta";
import { docentesAsignables, materiasGestionadas, periodosGestionados, periodosSimples, resumenDeNotas } from "@/server/academico/consultas";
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

  const [t, tm, tg, mensajes, cifras, notas, periodos, periodosLista, materias, docentes] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "academic" }),
    mensajesCliente(["academic", "reports"]),
    cifrasAcademicas(),
    resumenDeNotas({ periodoId, umbrales: UMBRAL_BANDA }),
    periodosGestionados(),
    periodosSimples(),
    materiasGestionadas({ periodoId: null, busqueda: "" }),
    docentesAsignables(),
  ]);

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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={notas.total} etiqueta={t("academic.stats.grades")} icono={Star} />
        <StatCard valor={notas.promedio === null ? "—" : notas.promedio.toFixed(1)} etiqueta={t("academic.stats.average")} icono={BarChart3} acento />
        <StatCard valor={notas.aprobadas} etiqueta={t("academic.stats.passed")} icono={GraduationCap} />
        <StatCard valor={notas.total - notas.aprobadas} etiqueta={t("academic.stats.failed")} icono={ShieldAlert} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <PanelAcademicoReportes
          bandas={BANDAS.map((banda) => ({ nombre: tg(`gradeBand.${banda}` as never), valor: notas[banda], color: COLOR_BANDA[banda] }))}
        />
        <GestionPeriodos periodos={periodos} puedeEscribir={false} modo="reporte" />
        <GestionMaterias materias={materias} periodos={periodosLista} docentes={docentes} puedeEscribir={false} hayMas={false} hayFiltro={false} modo="reporte" />
      </NextIntlClientProvider>

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard valor={cifras.estudiantes} etiqueta={t("academic.stats.students")} icono={Users} />
        <StatCard valor={cifras.materias} etiqueta={t("academic.stats.subjects")} icono={Library} />
      </div>
    </PageContainer>
  );
}
