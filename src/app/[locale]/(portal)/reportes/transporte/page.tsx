import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { EncabezadoPeriodo, etiquetaClave } from "@/components/reportes/encabezado-periodo";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { GraficoBarras } from "@/components/ui/grafico";
import { Bus, Info, Route, Ticket, Users, Wallet } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { clavesDelPeriodo, leerPeriodo } from "@/lib/periodo-reporte";
import {
  pasajePorLugar,
  quienesMasUsan,
  resumenGuagua,
  resumenPasaje,
  tendenciaTransporte,
  usoPorDiaSemana,
  usoPorHorario,
  usoPorParada,
  viajesMasLlenos,
} from "@/server/reportes/transporte";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("transporte") };
}

/**
 * Reportes › Transporte: guagua y pasaje en un período (día, semana, mes o año). Pide
 * `transporte.gestionar`, lo mismo que la pantalla de transporte de Operaciones.
 */
export default async function ReporteTransporte({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string; fecha?: string }>;
}) {
  const [{ locale }, filtros] = await Promise.all([params, searchParams]);

  await requerirPermiso("transporte.gestionar");

  const hoy = claveDia();
  const p = leerPeriodo(filtros, hoy);
  const [t, tm, ti, guagua, pasaje, llenos, horarios, dias, paradas, lugares, quienes, tendencia] = await Promise.all([
    getTranslations({ locale, namespace: "reports.transporte" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "reports.intro" }),
    resumenGuagua(p),
    resumenPasaje(p),
    viajesMasLlenos(p),
    usoPorHorario(p),
    usoPorDiaSemana(p),
    usoPorParada(p),
    pasajePorLugar(p),
    quienesMasUsan(p),
    tendenciaTransporte(p),
  ]);
  // «RD$», como lo escribe la Fundación; el formato de moneda de Intl pondría «DOP».
  const pesos = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const dinero = { format: (n: number) => `RD$ ${pesos.format(n)}` };
  const numero = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const porClave = new Map(tendencia.map((x) => [x.clave, x]));
  // Un solo día no tiene tendencia: se ve por horario.
  const serie = p.tipo === "dia" ? [] : clavesDelPeriodo(p).map((c) => ({ nombre: etiquetaClave(c, locale, p.tipo), pasajeros: porClave.get(c)?.pasajeros ?? 0, pasajes: porClave.get(c)?.pasajes ?? 0 }));
  const fecha = (f: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${f}T00:00:00Z`));

  // Tablas primero (dic 2026): cada desglose es una tabla exportable; la tendencia lleva además su gráfico de barras.
  const tabla = (titulo: string, primera: string, datos: Record<string, string | number>[], series: { clave: string; nombre: string }[]) => (
    <TablaReporte
      titulo={titulo}
      vacio={t("vacio")}
      columnas={[{ etiqueta: primera }, ...series.map((x) => ({ etiqueta: x.nombre, numero: true }))]}
      filas={datos.map((d) => [d.nombre, ...series.map((x) => d[x.clave] ?? 0)])}
    />
  );

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte titulo={tm("transporte")} intro={ti("transporte")} />
      <EncabezadoPeriodo periodo={p} hoy={hoy} />

      <p className="text-label flex items-start gap-2 rounded-control bg-marca-50 px-3 py-2 text-marca-700">
        <Info className="mt-0.5 size-4 shrink-0" />
        {t("aviso")}
      </p>

      <section aria-label={t("guagua")} className="space-y-3">
        <h2 className="text-section text-tinta">{t("guagua")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard valor={guagua.viajes} etiqueta={t("viajes")} icono={Bus} />
          <StatCard valor={guagua.pasajeros} etiqueta={t("pasajeros")} icono={Users} acento />
          <StatCard valor={guagua.estudiantes} etiqueta={t("estudiantes")} icono={Users} />
          <StatCard valor={`${numero.format(guagua.promedio)} · ${guagua.maximo}`} etiqueta={`${t("promedio")} · ${t("maximo")}`} icono={Route} />
        </div>
      </section>

      <section aria-label={t("pasaje")} className="space-y-3">
        <h2 className="text-section text-tinta">{t("pasaje")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard valor={pasaje.entregas} etiqueta={t("entregas")} icono={Ticket} />
          <StatCard valor={pasaje.estudiantes} etiqueta={t("estudiantesPasaje")} icono={Users} />
          <StatCard valor={dinero.format(pasaje.monto)} etiqueta={t("monto")} icono={Wallet} acento />
        </div>
      </section>

      {serie.length > 0 && (
        <div className="space-y-3">
          {tabla(t("tendencia"), t("fecha"), serie, [{ clave: "pasajeros", nombre: t("pasajeros") }, { clave: "pasajes", nombre: t("entregas") }])}
          <div className="rounded-card border-linea bg-card border p-4">
            <GraficoBarras
              datos={serie}
              claveX="nombre"
              series={[{ clave: "pasajeros", nombre: t("pasajeros") }, { clave: "pasajes", nombre: t("entregas") }]}
              etiqueta={t("tendencia")}
              vacio={t("vacio")}
              orientacion="filas"
              radioEje={120}
              altura={Math.max(160, serie.length * 36 + 40)}
            />
          </div>
        </div>
      )}

      <TablaReporte
        titulo={t("masLlenos")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("fecha") }, { etiqueta: t("horario") }, { etiqueta: t("ruta") }, { etiqueta: t("estado") }, { etiqueta: t("pasajeros"), numero: true }]}
        filas={llenos.map((v) => [fecha(v.fecha), `${v.hora} · ${v.horario}`, v.ruta, t(`estados.${v.estado}` as never), v.pasajeros])}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {tabla(t("porHorario"), t("horario"), horarios.map((h) => ({ nombre: h.nombre, pasajeros: h.pasajeros })), [{ clave: "pasajeros", nombre: t("pasajeros") }])}
        {tabla(t("porDia"), t("fecha"), dias.map((d) => ({ nombre: t(`dias.${d.dia}` as never), pasajeros: d.pasajeros })), [{ clave: "pasajeros", nombre: t("pasajeros") }])}
        {tabla(t("porParada"), t("ruta"), paradas.map((x) => ({ nombre: x.nombre, pasajeros: x.pasajeros })), [{ clave: "pasajeros", nombre: t("pasajeros") }])}
        {tabla(t("porLugar"), t("ruta"), lugares.map((l) => ({ nombre: l.nombre || t("sinLugar"), entregas: l.entregas })), [{ clave: "entregas", nombre: t("entregas") }])}
      </div>

      <TablaReporte
        titulo={t("quienes")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("estudiante") }, { etiqueta: t("viajesGuagua"), numero: true }, { etiqueta: t("entregas"), numero: true }, { etiqueta: t("monto"), numero: true }]}
        filas={quienes.map((q) => [
          <Link key={q.id} href={`/estudiantes/expedientes/${q.id}`} className="font-medium text-marca-700 hover:underline">
            {q.nombre}
          </Link>,
          q.viajes,
          q.pasajes,
          q.monto > 0 ? dinero.format(q.monto) : "—",
        ])}
        exportar={quienes.map((q) => [q.nombre, q.viajes, q.pasajes, q.monto])}
      />
    </PageContainer>
  );
}
