import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { SelectorMes } from "@/components/app/selector-mes";
import { cartaCumplida } from "@/lib/correos-patrocinador";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cumpleElMes } from "@/lib/servicio-mensual";
import { planillaDelMes, resumenDelMes, ultimosDoceMeses } from "@/server/bienestar/consultas";
import { listaDeReunion, situacionDeReunion } from "@/server/bienestar/reunion-mensual";
import { becadosPorCarrera, becadosPorUniversidad, cifrasDeBecados } from "@/server/reportes/estudiantes";

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("estudiantes") };
}

/**
 * Reportes › Estudiantes: cuántos becados hay, dónde estudian y cómo van con el servicio mensual. El cumplimiento
 * del servicio pide además `operaciones.leer`, como el reporte que reemplaza (`/reportes/servicios`).
 */
export default async function ReporteEstudiantes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mes?: string }>;
}) {
  const [{ locale }, { mes }] = await Promise.all([params, searchParams]);
  const usuario = await requerirPermiso("expedientes.leer");
  const verServicio = usuarioTienePermiso(usuario, "operaciones.leer");

  const [t, tm, te, ts, cifras, universidades, carreras, meses] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "executive" }),
    getTranslations({ locale, namespace: "monthlyServices" }),
    cifrasDeBecados(),
    becadosPorUniversidad(),
    becadosPorCarrera(),
    verServicio ? ultimosDoceMeses() : Promise.resolve([] as string[]),
  ]);
  const elegido = MES.test(mes ?? "") && meses.includes(mes!) ? mes! : (meses[0] ?? "");
  const [filas, resumen] = verServicio && elegido ? await Promise.all([planillaDelMes(elegido), resumenDelMes(elegido)]) : [[], null];
  // La reunión convoca a más gente que el servicio (también a la Academia): su porcentaje sale de su propia lista.
  const [situacionReunion, lista] = verServicio && elegido ? await Promise.all([situacionDeReunion(elegido), listaDeReunion(elegido)]) : ["sin_reunion", []];
  const convocados = lista.filter((c) => c.asistio || !c.excusado);
  const sinDato = (nombre: string) => (nombre === "" ? te("charts.unassigned") : nombre);

  const aplicanCarta = filas.filter((f) => f.correo !== "no_aplica").length;
  const conCarta = filas.filter((f) => cartaCumplida(f.correo)).length;
  const conPendientes = filas.filter((f) => !cumpleElMes(f)).length;
  const conExcusa = filas.filter((f) => f.servicio_excusado || f.reunion_excusada).length;
  const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("estudiantes")} intro={t("intro.estudiantes")} />

      <CifrasReporte
        cifras={[
          { etiqueta: te("kpi.activeScholars"), valor: cifras.activos },
          { etiqueta: te("kpi.atRisk"), valor: cifras.enRiesgo, desglose: "becados.riesgo" },
          { etiqueta: t("students.onProbation"), valor: cifras.enPrueba, desglose: "becados.prueba" },
          { etiqueta: t("students.foundationOnly"), valor: cifras.sinPatrocinador, desglose: "becados.soloFundacion" },
        ]}
      />

      {[
        { clave: "becados.universidad" as const, titulo: te("charts.byUniversity"), eje: t("students.university"), datos: universidades },
        { clave: "becados.carrera" as const, titulo: te("charts.byCareer"), eje: te("charts.career"), datos: carreras },
      ].map((g) => (
        // El desglose pide la lista con el nombre crudo ('' = sin dato); lo que se lee es `sinDato(nombre)`.
        <TablaReporte
          key={g.clave}
          titulo={g.titulo}
          vacio={te("charts.empty")}
          columnas={[{ etiqueta: g.eje }, { etiqueta: te("charts.scholars"), numero: true }]}
          filas={g.datos.map((d) => [sinDato(d.nombre), d.valor])}
          desgloses={g.datos.map((d) => (d.valor > 0 ? { clave: g.clave, valor: d.nombre, titulo: `${g.titulo} · ${sinDato(d.nombre)}` } : null))}
        />
      ))}

      {verServicio && resumen && (
        <section aria-labelledby="titulo-servicio" className="space-y-3">
          <div className="no-imprimir flex flex-wrap items-center justify-end gap-3">
            <Suspense fallback={null}>
              <SelectorMes meses={meses} valor={elegido} etiqueta={ts("month")} />
            </Suspense>
          </div>
          <CifrasReporte
            titulo={`${ts("title")} · ${new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${elegido}-01T00:00:00Z`))}`}
            cifras={[
              { etiqueta: ts("stats.called"), valor: resumen.total },
              { etiqueta: ts("stats.service"), valor: resumen.total > 0 ? `${pct(resumen.con_servicio, resumen.total)} %` : "—" },
              { etiqueta: ts("stats.meeting"), valor: situacionReunion === "celebrada" && convocados.length > 0 ? `${pct(convocados.filter((c) => c.asistio).length, convocados.length)} %` : "—" },
              { etiqueta: ts("stats.letter"), valor: aplicanCarta > 0 ? `${pct(conCarta, aplicanCarta)} %` : "—" },
              { etiqueta: ts("chartUpToDate"), valor: Math.max(0, filas.length - conPendientes) },
              { etiqueta: ts("chartWithPending"), valor: conPendientes },
              { etiqueta: ts("stats.excused"), valor: conExcusa },
            ]}
          />
        </section>
      )}
    </PageContainer>
  );
}
