import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoPeriodo } from "@/components/reportes/encabezado-periodo";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { leerPeriodo } from "@/lib/periodo-reporte";
import { resumenSolicitudes, solicitudesEnEspera, solicitudesPorEstado, solicitudesPorRol, solicitudesPorTipo } from "@/server/reportes/solicitudes";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("solicitudes") };
}

/** Reportes › Solicitudes: cuántas llegan en el período, de qué tipo, cuánto tardan y qué sigue esperando hoy. */
export default async function ReporteSolicitudes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string; fecha?: string }>;
}) {
  const [{ locale }, filtros] = await Promise.all([params, searchParams]);

  await requerirPermiso("solicitudes.gestionar");

  const hoy = claveDia();
  const p = leerPeriodo(filtros, hoy);
  const [t, tr, tq, tRoles, resumen, tipos, estados, roles, espera] = await Promise.all([
    getTranslations({ locale, namespace: "reports.solicitudes" }),
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "requests" }),
    getTranslations({ locale, namespace: "roles" }),
    resumenSolicitudes(p),
    solicitudesPorTipo(p),
    solicitudesPorEstado(p),
    solicitudesPorRol(p),
    solicitudesEnEspera(),
  ]);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tr("menu.solicitudes")} intro={tr("intro.solicitudes")} />
      <EncabezadoPeriodo periodo={p} hoy={hoy} />

      <CifrasReporte
        cifras={[
          { etiqueta: t("recibidas"), valor: resumen.recibidas },
          { etiqueta: t("abiertas"), valor: resumen.abiertas },
          { etiqueta: t("rechazadas"), valor: resumen.rechazadas },
          { etiqueta: t("canceladas"), valor: resumen.canceladas },
          { etiqueta: t("diasPromedio"), valor: resumen.dias ?? "—" },
          { etiqueta: t("enEspera"), valor: espera.length },
        ]}
      />

      <TablaReporte
        titulo={t("porTipo")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("tipo") }, { etiqueta: t("recibidas"), numero: true }, { etiqueta: t("abiertas"), numero: true }, { etiqueta: t("rechazadas"), numero: true }, { etiqueta: t("diasPromedio"), numero: true }]}
        filas={tipos.map((x) => [tq(`type.${x.tipo}`), x.recibidas, x.abiertas, x.rechazadas, x.dias ?? "—"])}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <TablaReporte titulo={t("porEstado")} vacio={t("vacio")} columnas={[{ etiqueta: t("estado") }, { etiqueta: t("cantidad"), numero: true }]} filas={estados.map((x) => [tq(`status.${x.estado}`), x.total])} />
        <TablaReporte titulo={t("porRol")} vacio={t("vacio")} columnas={[{ etiqueta: t("quien") }, { etiqueta: t("cantidad"), numero: true }]} filas={roles.map((x) => [x.rol ? tRoles(x.rol as never) : t("sinCuenta"), x.total])} />
      </div>

      <TablaReporte
        titulo={t("esperando")}
        vacio={t("nadaEsperando")}
        columnas={[{ etiqueta: t("folio") }, { etiqueta: t("solicitud") }, { etiqueta: t("quien") }, { etiqueta: t("tipo") }, { etiqueta: t("estado") }, { etiqueta: t("laTiene") }, { etiqueta: t("dias"), numero: true }]}
        filas={espera.map((s) => [`#${s.folio}`, s.titulo, s.pide ?? t("sinCuenta"), tq(`type.${s.tipo}`), tq(`status.${s.estado}`), s.responsable ?? t("nadie"), s.dias])}
      />
    </PageContainer>
  );
}
