import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { PanelAcademicoReportes } from "@/components/reportes/paneles-reportes";
import { SelectorFiltro } from "@/components/reportes/selector-filtro";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { periodosSimples } from "@/server/academico/consultas";
import { clases360, entregasDeClases360, entregasPorRevisar, inscritosDeClase360 } from "@/server/profesor/consultas";
import { cifrasAcademicas, promedioPorMateria360 } from "@/server/reportes/consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("g360") };
}

/** Reportes › Global Effect 360: promedio por materia, entregas e inscritos por clase, en tablas. */
export default async function Reporte360({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const [{ locale }, { periodo }] = await Promise.all([params, searchParams]);
  await requerirPermiso("academico.leer");
  const periodoId = periodo && UUID.test(periodo) ? periodo : null;

  const [t, tm, td, tc, mensajes, cifras, porMateria, periodosLista, clases, entregasBrutas, todasBrutas] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "reports.academicDoc" }),
    getTranslations({ locale, namespace: "academic.classes360" }),
    mensajesCliente(["academic", "reports"]),
    cifrasAcademicas(),
    promedioPorMateria360(periodoId),
    periodosSimples(),
    clases360(null),
    entregasPorRevisar(null, 20),
    entregasDeClases360(null),
  ]);
  const porClase = await Promise.all(clases.map(async (c) => [c.id, await inscritosDeClase360(c.id)] as const));
  const pendientes = entregasBrutas.filter((e) => e.materia_360_id != null).length;
  const calificadas = todasBrutas.filter((e) => (e as { estado?: string }).estado === "calificada").length;

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte
        titulo={tm("g360")}
        intro={t("intro.g360")}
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
          { etiqueta: t("academic.stats.g360Students"), valor: cifras.cursando_360 },
          { etiqueta: t("academic.stats.g360Subjects"), valor: cifras.clases_360 },
        ]}
      />

      <NextIntlClientProvider messages={mensajes}>
        <PanelAcademicoReportes porMateria={porMateria.map((fila) => ({ nombre: fila.clave, valor: fila.promedio }))} />
      </NextIntlClientProvider>

      {/* Las clases de 360, antes como tablero en modo reporte, ahora como tablas (dic 2026). */}
      <CifrasReporte
        titulo={td("entregas")}
        cifras={[
          { etiqueta: tc("chartPending"), valor: pendientes },
          { etiqueta: tc("chartGraded"), valor: calificadas },
        ]}
      />
      <TablaReporte
        titulo={tc("chartEnrolledTitle")}
        vacio={tc("chartEmpty")}
        columnas={[{ etiqueta: td("clase") }, { etiqueta: td("inscritos"), numero: true }]}
        filas={[...porClase].map(([id, lista]) => [clases.find((c) => c.id === id)?.nombre ?? "—", lista.length]).sort((a, b) => Number(b[1]) - Number(a[1]))}
      />
    </PageContainer>
  );
}
