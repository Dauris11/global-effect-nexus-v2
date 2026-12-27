import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { CifrasReporte } from "@/components/reportes/cifras-reporte";
import { EncabezadoPeriodo, etiquetaClave } from "@/components/reportes/encabezado-periodo";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { Info } from "@/components/ui/icon";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { clavesDelPeriodo, leerPeriodo } from "@/lib/periodo-reporte";
import { usuarioTienePermiso } from "@/lib/rbac";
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
 * `transporte.gestionar`, lo mismo que la pantalla de transporte de Operaciones. Lo que se pagó de pasaje solo lo ve quien ve contabilidad.
 */
export default async function ReporteTransporte({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ periodo?: string; fecha?: string }>;
}) {
  const [{ locale }, filtros] = await Promise.all([params, searchParams]);

  const usuario = await requerirPermiso("transporte.gestionar");
  const conDinero = usuarioTienePermiso(usuario, "contabilidad.leer");

  const hoy = claveDia();
  const p = leerPeriodo(filtros, hoy);
  const [t, tm, ti, guagua, pasaje, llenos, horarios, dias, paradas, lugares, quienes, tendencia] = await Promise.all([
    getTranslations({ locale, namespace: "reports.transporte" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    getTranslations({ locale, namespace: "reports.intro" }),
    resumenGuagua(p),
    resumenPasaje(p, conDinero),
    viajesMasLlenos(p),
    usoPorHorario(p),
    usoPorDiaSemana(p),
    usoPorParada(p),
    pasajePorLugar(p),
    quienesMasUsan(p, conDinero),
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

  // El reporte es sus tablas (dic 2026): cada desglose, también la tendencia, es una tabla que sale en la exportación.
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

      <CifrasReporte
        titulo={t("guagua")}
        cifras={[
          { etiqueta: t("viajes"), valor: guagua.viajes },
          { etiqueta: t("pasajeros"), valor: guagua.pasajeros },
          { etiqueta: t("subieron"), valor: guagua.subieron ?? "—" },
          { etiqueta: t("estudiantes"), valor: guagua.estudiantes },
          { etiqueta: `${t("promedio")} · ${t("maximo")}`, valor: `${numero.format(guagua.promedio)} · ${guagua.maximo}` },
        ]}
      />

      <CifrasReporte
        titulo={t("pasaje")}
        cifras={[
          { etiqueta: t("entregas"), valor: pasaje.entregas },
          { etiqueta: t("estudiantesPasaje"), valor: pasaje.estudiantes },
          ...(pasaje.monto === null ? [] : [{ etiqueta: t("monto"), valor: dinero.format(pasaje.monto) }]),
        ]}
      />

      {serie.length > 0 && tabla(t("tendencia"), t("fecha"), serie, [{ clave: "pasajeros", nombre: t("pasajeros") }, { clave: "pasajes", nombre: t("entregas") }])}

      <TablaReporte
        titulo={t("masLlenos")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("fecha") }, { etiqueta: t("horario") }, { etiqueta: t("ruta") }, { etiqueta: t("estado") }, { etiqueta: t("pasajeros"), numero: true }, { etiqueta: t("subieron"), numero: true }]}
        filas={llenos.map((v) => [fecha(v.fecha), `${v.hora} · ${v.horario}`, v.ruta, t(`estados.${v.estado}` as never), v.pasajeros, v.subieron ?? "—"])}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {tabla(t("porHorario"), t("horario"), horarios.map((h) => ({ nombre: h.nombre, pasajeros: h.pasajeros, subieron: h.subieron ?? "—" })), [{ clave: "pasajeros", nombre: t("pasajeros") }, { clave: "subieron", nombre: t("subieron") }])}
        {tabla(t("porDia"), t("fecha"), dias.map((d) => ({ nombre: t(`dias.${d.dia}` as never), pasajeros: d.pasajeros })), [{ clave: "pasajeros", nombre: t("pasajeros") }])}
        {tabla(t("porParada"), t("ruta"), paradas.map((x) => ({ nombre: x.nombre, pasajeros: x.pasajeros })), [{ clave: "pasajeros", nombre: t("pasajeros") }])}
        {tabla(t("porLugar"), t("ruta"), lugares.map((l) => ({ nombre: l.nombre || t("sinLugar"), entregas: l.entregas })), [{ clave: "entregas", nombre: t("entregas") }])}
      </div>

      <TablaReporte
        titulo={t("quienes")}
        vacio={t("vacio")}
        columnas={[{ etiqueta: t("estudiante") }, { etiqueta: t("viajesGuagua"), numero: true }, { etiqueta: t("entregas"), numero: true }, ...(conDinero ? [{ etiqueta: t("monto"), numero: true }] : [])]}
        filas={quienes.map((q) => [
          <Link key={q.id} href={`/estudiantes/expedientes/${q.id}`} className="font-medium text-marca-700 hover:underline">
            {q.nombre}
          </Link>,
          q.viajes,
          q.pasajes,
          ...(conDinero ? [q.monto ? dinero.format(q.monto) : "—"] : []),
        ])}
        exportar={quienes.map((q) => [q.nombre, q.viajes, q.pasajes, ...(conDinero ? [q.monto ?? 0] : [])])}
      />
    </PageContainer>
  );
}
