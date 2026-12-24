import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { StatusBadge } from "@/components/app/status-badge";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { becadosPorPatrocinador, cifrasDePatrocinio, coberturaPorUniversidad, patrocinadoresPorEstado, patrocinioPorTipo, patrociniosConFin, patrociniosDeNoActivos } from "@/server/reportes/patrocinadores";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("patrocinadores") };
}

/** Reportes › Patrocinadores: cuántos hay y de qué tipo, a quién acompañan, y la cobertura de las becas (con patrocinador o solo la Fundación). */
export default async function ReportePatrocinadores({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await requerirPermiso("patrocinadores.leer");

  const [t, tm, ts, te, cifras, porPatrocinador, tipos, estados, universidades, conFin, fuera] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "sponsors" }),
    getTranslations({ locale, namespace: "estados" }),
    cifrasDePatrocinio(),
    becadosPorPatrocinador(),
    patrocinioPorTipo(),
    patrocinadoresPorEstado(),
    coberturaPorUniversidad(),
    patrociniosConFin(),
    patrociniosDeNoActivos(),
  ]);
  const activos = cifras.becadosPatrocinados + cifras.soloFundacion;
  const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)} %` : "—");
  // Ver este reporte no da derecho a abrir expedientes: sin ese permiso el nombre va sin enlace.
  const abreExpediente = usuarioTienePermiso(usuario, "expedientes.leer");
  const becado = (f: { id: string; estudiante_id: string; estudiante: string }) =>
    abreExpediente ? (
      <Link key={f.id} href={`/estudiantes/expedientes/${f.estudiante_id}`} className="font-medium text-marca-700 hover:underline">
        {f.estudiante}
      </Link>
    ) : (
      f.estudiante
    );

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("patrocinadores")} intro={t("intro.patrocinadores")} />

      <CifrasReporte
        cifras={[
          { etiqueta: t("sponsors.active"), valor: cifras.activos },
          { etiqueta: t("sponsors.withScholars"), valor: cifras.conBecados },
          { etiqueta: t("sponsors.sponsoredScholars"), valor: cifras.becadosPatrocinados },
          { etiqueta: t("students.foundationOnly"), valor: cifras.soloFundacion, desglose: "becados.soloFundacion" },
          { etiqueta: t("sponsors.coverage"), valor: pct(cifras.becadosPatrocinados, activos) },
          { etiqueta: t("sponsors.endingSoon"), valor: conFin.filter((f) => f.situacion !== "vigente").length },
        ]}
      />

      <TablaReporte
        titulo={t("sponsors.chartTitle")}
        vacio={t("empty")}
        columnas={[{ etiqueta: tm("patrocinadores") }, { etiqueta: t("sponsors.scholars"), numero: true }]}
        filas={porPatrocinador.map((p) => [p.nombre, p.valor])}
        desgloses={porPatrocinador.map((p) => (p.valor > 0 ? { clave: "becados.patrocinador" as const, valor: p.id, titulo: `${t("sponsors.scholars")} · ${p.nombre}` } : null))}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <TablaReporte
          titulo={t("sponsors.byType")}
          vacio={t("empty")}
          columnas={[{ etiqueta: t("sponsors.type") }, { etiqueta: tm("patrocinadores"), numero: true }, { etiqueta: t("sponsors.withScholars"), numero: true }, { etiqueta: t("sponsors.scholars"), numero: true }]}
          filas={tipos.map((x) => [ts(`type.${x.tipo}`), x.patrocinadores, x.conBecados, x.becados])}
        />
        <TablaReporte
          titulo={t("sponsors.byStatus")}
          vacio={t("empty")}
          columnas={[{ etiqueta: t("col.estado") }, { etiqueta: tm("patrocinadores"), numero: true }]}
          filas={estados.map((x) => [ts(`state.${x.estado}` as never), x.total])}
        />
      </div>

      <TablaReporte
        titulo={t("sponsors.byUniversity")}
        vacio={t("empty")}
        columnas={[{ etiqueta: t("students.university") }, { etiqueta: t("sponsors.scholars"), numero: true }, { etiqueta: t("sponsors.sponsored"), numero: true }, { etiqueta: t("sponsors.foundation"), numero: true }, { etiqueta: t("sponsors.coverage"), numero: true }]}
        filas={universidades.map((u) => [u.nombre || t("sponsors.noUniversity"), u.becados, u.conPatrocinador, u.becados - u.conPatrocinador, pct(u.conPatrocinador, u.becados)])}
      />

      <TablaReporte
        titulo={t("sponsors.withEnd")}
        vacio={t("sponsors.noEnd")}
        columnas={[{ etiqueta: t("sponsors.scholar") }, { etiqueta: t("sponsors.sponsor") }, { etiqueta: t("sponsors.ends") }, { etiqueta: t("sponsors.situation") }]}
        filas={conFin.map((f) => [becado(f), f.patrocinador, fechaDdMmYyyy(f.termina), t(`sponsors.ending.${f.situacion}`)])}
        exportar={conFin.map((f) => [f.estudiante, f.patrocinador, fechaDdMmYyyy(f.termina), t(`sponsors.ending.${f.situacion}`)])}
      />

      {fuera.length > 0 && (
        <TablaReporte
          titulo={t("sponsors.notActive")}
          vacio={t("empty")}
          columnas={[{ etiqueta: t("sponsors.student") }, { etiqueta: t("col.estado") }, { etiqueta: t("sponsors.sponsor") }]}
          filas={fuera.map((f) => [becado(f), <StatusBadge key={f.id} status={f.estado} />, f.patrocinador])}
          exportar={fuera.map((f) => [f.estudiante, te(f.estado as never), f.patrocinador])}
        />
      )}
    </PageContainer>
  );
}
