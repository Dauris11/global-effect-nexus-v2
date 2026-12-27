import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageContainer } from "@/components/app/page-container";
import { SelectorMes } from "@/components/app/selector-mes";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { ultimosDoceMeses } from "@/server/bienestar/consultas";
import { asistenciaPorPersona, asistenciaPorReunion } from "@/server/reportes/reuniones";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;

  return { title: (await getTranslations({ locale, namespace: "reports.menu" }))("reuniones") };
}

/** Reportes › Reuniones: asistencia del mes, por reunión y por persona. */
export default async function ReporteReuniones({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ mes?: string }> }) {
  const usuario = await requerirPermiso("reuniones.reportes");
  const [{ locale }, { mes }, meses] = await Promise.all([params, searchParams, ultimosDoceMeses()]);
  const elegido = mes && meses.includes(mes) ? mes : meses[0];
  const [t, tr, reuniones, personas] = await Promise.all([
    getTranslations({ locale, namespace: "reports.reuniones" }),
    getTranslations({ locale, namespace: "reports" }),
    asistenciaPorReunion(elegido, usuario.id, usuarioTienePermiso(usuario, "reuniones.gestionar") && usuarioTienePermiso(usuario, "reuniones.ver_todas")),
    asistenciaPorPersona(elegido),
  ]);
  const suma = (k: "asistieron" | "ausentes" | "justificados" | "sin_marcar") => reuniones.reduce((s, r) => s + r[k], 0);
  // Lo justificado y lo que nadie marcó no cuenta ni a favor ni en contra.
  const pct = (si: number, no: number) => (si + no > 0 ? `${Math.round((si / (si + no)) * 100)} %` : "—");

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tr("menu.reuniones")} intro={tr("intro.reuniones")} />
      <div className="no-imprimir flex justify-end">
        <Suspense fallback={null}>
          <SelectorMes meses={meses} valor={elegido} etiqueta={t("mes")} />
        </Suspense>
      </div>
      <CifrasReporte
        cifras={[
          { etiqueta: t("reuniones"), valor: reuniones.length },
          { etiqueta: t("asistencia"), valor: pct(suma("asistieron"), suma("ausentes")) },
          { etiqueta: t("ausencias"), valor: suma("ausentes") },
          { etiqueta: t("justificadas"), valor: suma("justificados") },
          { etiqueta: t("sinMarcar"), valor: suma("sin_marcar") },
        ]}
      />
      <TablaReporte
        titulo={t("porReunion")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("fecha") }, { etiqueta: t("reunion") }, ...["convocados", "asistieron", "ausentes", "justificadas", "sinMarcar", "asistencia", "minutosPromedio"].map((c) => ({ etiqueta: t(c), numero: true }))]}
        filas={reuniones.map((r) => [
          r.fecha,
          r.abre ? <Link key={r.id} href={`/calendario/reuniones/acta/${r.id}`} className="font-medium text-marca-700 hover:underline">{r.titulo}</Link> : r.titulo,
          r.convocados, r.asistieron, r.ausentes, r.justificados, r.sin_marcar, pct(r.asistieron, r.ausentes), r.minutos || "—",
        ])}
        exportar={reuniones.map((r) => [r.fecha, r.titulo, r.convocados, r.asistieron, r.ausentes, r.justificados, r.sin_marcar, pct(r.asistieron, r.ausentes), r.minutos || null])}
      />
      <TablaReporte
        titulo={t("porPersona")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("persona") }, ...["convocada", "asistio", "ausente", "justificada", "asistencia", "minutosEnSala"].map((c) => ({ etiqueta: t(c), numero: true }))]}
        filas={personas.map((p) => [p.nombre, p.convocada, p.asistio, p.ausente, p.justificada, pct(p.asistio, p.ausente), p.minutos || "—"])}
      />
    </PageContainer>
  );
}
