import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { requerirRol } from "@/lib/auth";
import { ROLES, type Rol } from "@/lib/rbac";
import {
  consumoPorAgente,
  consumoPorDia,
  consumoPorModelo,
  consumoPorRol,
  consumoYLimitesPorUsuario,
  resumenDelMesDetalle,
  type FilaConsumo,
} from "@/server/ia/consultas-admin";
import { resumenVozDelMes } from "@/server/ia/voz";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("ia") };
}

/** Reportes › Uso de IA. Antes estaba repetido: pestaña de Reportes y bloque del resumen ejecutivo. */
export default async function ReporteUsoIA({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  // Owner y developer (`esRolTotal`), igual que la pestaña que reemplaza.
  await requerirRol(["owner"]);

  const [t, tm, td, te, tv, tr, resumen, porDia, porRol, porAgente, porModelo, usuarios, voz] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "reports.iaDoc" }),
    getTranslations({ locale, namespace: "executive.ai" }),
    getTranslations({ locale, namespace: "iaAdmin.voz" }),
    getTranslations({ locale, namespace: "roles" }),
    resumenDelMesDetalle(),
    consumoPorDia(30),
    consumoPorRol(),
    consumoPorAgente(),
    consumoPorModelo(),
    consumoYLimitesPorUsuario(),
    resumenVozDelMes(),
  ]);
  const n = new Intl.NumberFormat(locale === "en" ? "en-US" : "es-DO");
  const usd = (v: number | null) => (v === null ? "—" : `US$ ${v.toFixed(2)}`);
  const nombreRol = (clave: string) => ((ROLES as readonly string[]).includes(clave) ? tr(clave as Rol) : clave);
  const fecha = (dia: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${dia}T00:00:00Z`));
  const columnasConsumo = (primera: string) => [{ etiqueta: primera }, { etiqueta: td("llamadas"), numero: true }, { etiqueta: td("tokens"), numero: true }, { etiqueta: td("costo"), numero: true }];
  const filasConsumo = (filas: FilaConsumo[], nombre: (c: string) => string = (c) => c) => filas.map((f) => [nombre(f.clave), f.llamadas, f.tokens, usd(f.costo)]);
  // En el archivo el costo va como número (Excel lo suma); en pantalla, con «US$».
  const exportarConsumo = (filas: FilaConsumo[], nombre: (c: string) => string = (c) => c) => filas.map((f) => [nombre(f.clave), f.llamadas, f.tokens, f.costo]);

  // El reporte de IA como documento (dic 2026): las mismas cifras que el panel de Configuración › IA, en tablas.
  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("ia")} intro={t("intro.ia")} />

      <CifrasReporte
        titulo={td("resumen")}
        cifras={[
          { etiqueta: te("kpi.calls"), valor: resumen.consultas },
          { etiqueta: te("kpi.users"), valor: resumen.personas },
          { etiqueta: td("conversaciones"), valor: resumen.conversaciones },
          { etiqueta: te("kpi.tokens"), valor: n.format(resumen.tokens) },
          { etiqueta: te("kpi.cost"), valor: usd(resumen.costo) },
        ]}
      />
      <CifrasReporte
        titulo={td("voz")}
        cifras={[
          { etiqueta: tv("lecturas"), valor: voz.lecturas },
          { etiqueta: tv("caracteres"), valor: n.format(voz.caracteres) },
          { etiqueta: tv("personas"), valor: voz.personas },
          { etiqueta: td("costoVoz"), valor: usd(voz.costoUsd) },
          { etiqueta: td("presupuesto"), valor: usd(voz.presupuestoUsd) },
        ]}
      />
      <TablaReporte
        titulo={td("porPersona")}
        vacio={te("charts.empty")}
        columnas={[{ etiqueta: td("persona") }, { etiqueta: td("rol") }, { etiqueta: td("conversaciones"), numero: true }, { etiqueta: td("tokens"), numero: true }, { etiqueta: td("costo"), numero: true }, { etiqueta: td("tope"), numero: true }]}
        filas={usuarios.filter((u) => u.tokensMes > 0 || u.conversaciones > 0).map((u) => [u.nombre, nombreRol(u.rol), u.conversaciones, u.tokensMes, usd(u.costo), u.topeEfectivo ?? "—"])}
        exportar={usuarios.filter((u) => u.tokensMes > 0 || u.conversaciones > 0).map((u) => [u.nombre, nombreRol(u.rol), u.conversaciones, u.tokensMes, u.costo, u.topeEfectivo])}
      />
      <TablaReporte titulo={te("charts.byRole")} vacio={te("charts.empty")} columnas={columnasConsumo(td("rol"))} filas={filasConsumo(porRol, nombreRol)} exportar={exportarConsumo(porRol, nombreRol)} />
      <TablaReporte titulo={te("charts.byAgent")} vacio={te("charts.empty")} columnas={columnasConsumo(td("agente"))} filas={filasConsumo(porAgente)} exportar={exportarConsumo(porAgente)} />
      <TablaReporte titulo={te("charts.byModel")} vacio={te("charts.empty")} columnas={columnasConsumo(td("modelo"))} filas={filasConsumo(porModelo)} exportar={exportarConsumo(porModelo)} />
      <TablaReporte
        titulo={te("charts.daily")}
        vacio={te("charts.empty")}
        columnas={[{ etiqueta: td("fecha") }, { etiqueta: td("tokens"), numero: true }]}
        filas={[...porDia].reverse().map((d) => [fecha(d.dia), d.tokens])}
      />
    </PageContainer>
  );
}
