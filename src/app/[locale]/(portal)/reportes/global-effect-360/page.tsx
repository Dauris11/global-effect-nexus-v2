import type { Metadata } from "next";
import { GraduationCap, Library } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { GestionClases360 } from "@/components/academico/gestion-clases-360";
import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { PanelAcademicoReportes } from "@/components/reportes/paneles-reportes";
import { SelectorFiltro } from "@/components/reportes/selector-filtro";
import { StatCard } from "@/components/ui/stat-card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { periodosSimples } from "@/server/academico/consultas";
import { asistenciaDeClases360 } from "@/server/profesor/asistencia";
import { asignacionesDeClases360, clases360, entregasDeClases360, entregasPorRevisar, inscritosDeClase360, periodosParaTareas360 } from "@/server/profesor/consultas";
import { cifrasAcademicas, promedioPorMateria360 } from "@/server/reportes/consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("g360") };
}

/** Reportes › Global Effect 360: promedio por materia y el modo `reporte` de las clases (entregas, asistencia). */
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

  const [t, tm, mensajes, cifras, porMateria, periodosLista, clases, entregasBrutas, todasBrutas, asistencia, periodosDeTarea, asignaciones] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    mensajesCliente(["academic", "reports"]),
    cifrasAcademicas(),
    promedioPorMateria360(periodoId),
    periodosSimples(),
    clases360(null),
    entregasPorRevisar(null, 20),
    entregasDeClases360(null),
    asistenciaDeClases360(null),
    periodosParaTareas360(null),
    asignacionesDeClases360(null),
  ]);
  const porClase = await Promise.all(clases.map(async (c) => [c.id, await inscritosDeClase360(c.id)] as const));
  // Para contar entregas no hacen falta los enlaces firmados.
  const sinEnlace = <T extends object>(filas: readonly T[]) => filas.map((e) => ({ ...e, enlace: null }));
  const entregasPorAsignacion: Record<string, ReturnType<typeof sinEnlace>> = {};
  for (const e of sinEnlace(todasBrutas)) (entregasPorAsignacion[(e as { asignacion_id: string }).asignacion_id] ??= []).push(e as never);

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

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard valor={cifras.cursando_360} etiqueta={t("academic.stats.g360Students")} icono={GraduationCap} acento />
        <StatCard valor={cifras.clases_360} etiqueta={t("academic.stats.g360Subjects")} icono={Library} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <PanelAcademicoReportes porMateria={porMateria.map((fila) => ({ nombre: fila.clave, valor: fila.promedio }))} />
        <GestionClases360
          clases={clases}
          inscritosPorClase={Object.fromEntries(porClase)}
          entregas={sinEnlace(entregasBrutas.filter((e) => e.materia_360_id != null)) as never}
          asistencia={asistencia}
          periodosDeTarea={periodosDeTarea}
          asignacionesPorClase={asignaciones}
          entregasPorAsignacion={entregasPorAsignacion as never}
          puedeProgramar={false}
          puedeCalificar={false}
          modo="reporte"
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
