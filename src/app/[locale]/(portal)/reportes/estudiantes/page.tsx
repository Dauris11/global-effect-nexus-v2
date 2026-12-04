import type { Metadata } from "next";
import { CalendarCheck, GraduationCap, HeartHandshake, Mail, Users } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { CifraAcademica } from "@/components/academico/cifra";
import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { SelectorMes } from "@/components/app/selector-mes";
import { GraficasServicios } from "@/components/bienestar/graficas-servicios";
import { BarrasDesglosables, CifraDesglosable } from "@/components/reportes/desglosables";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { planillaDelMes, resumenDelMes, ultimosDoceMeses } from "@/server/bienestar/consultas";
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
  const sinDato = (nombre: string) => (nombre === "" ? te("charts.unassigned") : nombre);

  const aplicanCarta = filas.filter((f) => f.correo !== "no_aplica").length;
  const conCarta = filas.filter((f) => f.correo === "cumplio").length;
  const conPendientes = filas.filter((f) => !f.hizo_servicio || !f.asistio_reunion || f.correo === "no_envio" || f.correo === "tardia" || f.correo === "en_revision").length;
  const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte exportar="reporte-estudiantes" titulo={tm("estudiantes")} intro={t("intro.estudiantes")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard valor={cifras.activos} etiqueta={te("kpi.activeScholars")} icono={GraduationCap} acento />
        <CifraDesglosable valor={cifras.enRiesgo} etiqueta={te("kpi.atRisk")} icono="alerta" clave="becados.riesgo" />
        <CifraDesglosable valor={cifras.enPrueba} etiqueta={t("students.onProbation")} icono="escudo" clave="becados.prueba" />
        <CifraDesglosable valor={cifras.sinPatrocinador} etiqueta={t("students.foundationOnly")} icono="fundacion" clave="becados.soloFundacion" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[
          { clave: "becados.universidad" as const, titulo: te("charts.byUniversity"), eje: t("students.university"), datos: universidades },
          { clave: "becados.carrera" as const, titulo: te("charts.byCareer"), eje: te("charts.career"), datos: carreras },
        ].map((g) => (
          <Card key={g.clave}>
            <CardHeader className="pb-2">
              <CardTitle>{g.titulo}</CardTitle>
            </CardHeader>
            <CardContent>
              {/* `filtro` lleva el nombre crudo ('' = sin dato) para pedir la lista; `nombre` es lo que se lee. */}
              <BarrasDesglosables
                clave={g.clave}
                campo="filtro"
                prefijo={g.titulo}
                datos={g.datos.map((d) => ({ nombre: sinDato(d.nombre), valor: d.valor, filtro: d.nombre }))}
                claveX="nombre"
                nombreEjeX={g.eje}
                series={[{ clave: "valor", nombre: te("charts.scholars") }]}
                etiqueta={g.titulo}
                vacio={te("charts.empty")}
                orientacion="filas"
                radioEje={170}
              />
            </CardContent>
          </Card>
        ))}
      </div>

      {verServicio && resumen && (
        <section aria-labelledby="titulo-servicio" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="titulo-servicio" className="text-section text-tinta">
              {ts("title")}
            </h2>
            <Suspense fallback={null}>
              <SelectorMes meses={meses} valor={elegido} etiqueta={ts("month")} />
            </Suspense>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <CifraAcademica valor={resumen.total} etiqueta={ts("stats.called")} icono={Users} />
            <CifraAcademica valor={resumen.total > 0 ? `${pct(resumen.con_servicio, resumen.total)}%` : "—"} etiqueta={ts("stats.service")} icono={HeartHandshake} acento />
            <CifraAcademica valor={resumen.total > 0 ? `${pct(resumen.con_reunion, resumen.total)}%` : "—"} etiqueta={ts("stats.meeting")} icono={CalendarCheck} />
            <CifraAcademica valor={aplicanCarta > 0 ? `${pct(conCarta, aplicanCarta)}%` : "—"} etiqueta={ts("stats.letter")} icono={Mail} />
          </div>
          <GraficasServicios
            alDia={Math.max(0, filas.length - conPendientes)}
            conPendientes={conPendientes}
            porcentajes={{ servicio: pct(resumen.con_servicio, resumen.total), reunion: pct(resumen.con_reunion, resumen.total), carta: pct(conCarta, aplicanCarta) }}
            etiquetas={{
              tituloBalance: ts("chartBalanceTitle"),
              tituloRequisitos: ts("chartBreakdownTitle"),
              alDia: ts("chartUpToDate"),
              conPendientes: ts("chartWithPending"),
              servicio: ts("stats.service"),
              reunion: ts("stats.meeting"),
              carta: ts("stats.letter"),
              vacio: ts("chartEmpty"),
            }}
          />
        </section>
      )}
    </PageContainer>
  );
}
