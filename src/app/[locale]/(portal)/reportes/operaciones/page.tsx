import type { Metadata } from "next";
import { ClipboardList, FolderKanban, ListTodo } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { PanelOperacionesReportes } from "@/components/reportes/paneles-reportes";
import { StatCard } from "@/components/ui/stat-card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { colorDeEstado } from "@/lib/status-map";
import { cifrasDeOperaciones, proyectosParaReporte, proyectosPorEstado, tareasPorEstado } from "@/server/reportes/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("operaciones") };
}

/** Reportes › Operaciones: proyectos y tareas. Los estados se pintan con su token semántico (ronda 4). */
export default async function ReporteOperaciones({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requerirPermiso("operaciones.leer");

  const [t, tm, ta, mensajes, cifras, proyectos, porEstado, tareas] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "admin" }),
    mensajesCliente(["reports"]),
    cifrasDeOperaciones(),
    proyectosParaReporte(),
    proyectosPorEstado(),
    tareasPorEstado(),
  ]);
  const estadoProyecto = (e: string) => (ta.has(`projectStatus.${e}` as never) ? ta(`projectStatus.${e}` as never) : e);
  // Dos proyectos con el mismo nombre se leían como uno repetido en la gráfica: se les añade el inicio.
  const fechaCorta = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const nombreProyecto = (p: (typeof proyectos)[number]) =>
    p.repetido && p.inicio ? t("ops.sameName", { nombre: p.nombre, inicio: fechaCorta.format(new Date(`${p.inicio}T00:00:00Z`)) }) : p.nombre;
  const estadoTarea = (e: string) => (ta.has(`taskStatus.${e}` as never) ? ta(`taskStatus.${e}` as never) : e);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte exportar="reporte-operaciones" titulo={tm("operaciones")} intro={t("intro.operaciones")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={cifras.proyectos} etiqueta={t("ops.stats.projects")} icono={FolderKanban} />
        <StatCard valor={cifras.en_curso} etiqueta={t("ops.stats.running")} icono={ClipboardList} acento />
        <StatCard valor={cifras.completados} etiqueta={t("ops.stats.done")} icono={FolderKanban} />
        <StatCard valor={cifras.tareas_abiertas} etiqueta={t("ops.stats.openTasks")} icono={ListTodo} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <PanelOperacionesReportes
          porEstado={porEstado.map((fila) => ({ nombre: estadoProyecto(fila.estado), valor: fila.total, color: colorDeEstado(fila.estado), clave: fila.estado }))}
          tareas={tareas.map((fila) => ({ nombre: estadoTarea(fila.estado), valor: fila.total, color: colorDeEstado(fila.estado), clave: fila.estado }))}
          avanceProyectos={proyectos
            .filter((fila) => fila.tareas > 0)
            .map((fila) => ({ nombre: nombreProyecto(fila), valor: Math.round((fila.hechas / fila.tareas) * 100) }))}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
