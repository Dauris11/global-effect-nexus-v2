import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { fechaDdMmYyyy } from "@/lib/fechas";
import { equiposFuera, inventarioPorCategoria, inventarioPorCustodio, inventarioPorUbicacion, resumenInventario } from "@/server/reportes/inventario";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("inventario") };
}

/** Reportes › Inventario: qué hay hoy, dónde está, quién lo tiene y qué falta por volver. */
export default async function ReporteInventario({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  await requerirPermiso("inventario.leer");

  const [t, tr, ti, resumen, categorias, ubicaciones, custodios, fuera] = await Promise.all([
    getTranslations({ locale, namespace: "reports.inventario" }),
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "admin.inventario" }),
    resumenInventario(),
    inventarioPorCategoria(),
    inventarioPorUbicacion(),
    inventarioPorCustodio(),
    equiposFuera(),
  ]);
  const pesos = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const dinero = (n: number) => `RD$ ${pesos.format(n)}`;

  // El valor sale como número en la exportación, para poder sumarlo en Excel.
  const grupo = (titulo: string, primera: string, filas: { nombre: string; equipos: number; valor: number }[]) => (
    <TablaReporte
      titulo={titulo}
      vacio={t("vacio")}
      columnas={[{ etiqueta: primera }, { etiqueta: t("equipos"), numero: true }, { etiqueta: t("valor"), numero: true }]}
      filas={filas.map((f) => [f.nombre, f.equipos, dinero(f.valor)])}
      exportar={filas.map((f) => [f.nombre, f.equipos, f.valor])}
    />
  );

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tr("menu.inventario")} intro={tr("intro.inventario")} />

      <CifrasReporte
        cifras={[
          { etiqueta: t("equipos"), valor: resumen.equipos },
          { etiqueta: t("operativos"), valor: resumen.operativos },
          { etiqueta: t("prestados"), valor: resumen.prestados },
          { etiqueta: t("mantenimiento"), valor: resumen.mantenimiento },
          { etiqueta: t("vencidos"), valor: resumen.vencidos },
          { etiqueta: t("bajas"), valor: resumen.bajas },
          { etiqueta: t("sinVerificar"), valor: resumen.sinVerificar },
          { etiqueta: t("valor"), valor: dinero(resumen.valor) },
        ]}
      />

      <TablaReporte
        titulo={t("fuera")}
        vacio={t("nadaFuera")}
        columnas={[{ etiqueta: t("codigo") }, { etiqueta: t("equipo") }, { etiqueta: t("estado") }, { etiqueta: t("custodio") }, { etiqueta: t("devolucion") }]}
        filas={fuera.map((f) => [
          f.codigo,
          <Link key={f.id} href={`/operaciones/inventario/${f.id}`} className="font-medium text-marca-700 hover:underline">
            {f.nombre}
          </Link>,
          ti(`estados.${f.estado}`),
          f.custodio ?? t("sinCustodio"),
          vuelve(f),
        ])}
        exportar={fuera.map((f) => [f.codigo, f.nombre, ti(`estados.${f.estado}`), f.custodio ?? t("sinCustodio"), vuelve(f)])}
      />

      {grupo(t("porCategoria"), t("categoria"), categorias.map((c) => ({ ...c, nombre: ti(`categorias.${c.nombre}`) })))}
      <div className="grid gap-4 lg:grid-cols-2">
        {grupo(t("porUbicacion"), t("ubicacion"), ubicaciones)}
        {grupo(t("porCustodio"), t("custodio"), custodios.map((c) => ({ ...c, nombre: c.nombre ?? t("sinCustodio") })))}
      </div>
    </PageContainer>
  );

  function vuelve(f: { devolucion: string | null; vencido: boolean }): string {
    if (!f.devolucion) return t("sinFecha");

    return f.vencido ? t("vencida", { fecha: fechaDdMmYyyy(f.devolucion) }) : fechaDdMmYyyy(f.devolucion);
  }
}
