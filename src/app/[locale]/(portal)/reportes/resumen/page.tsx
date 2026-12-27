import type { Metadata } from "next";
import { AlertTriangle, Gavel, GraduationCap, HandCoins, HeartHandshake, Landmark, TrendingUp, UserX } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { BarraExportarReporte } from "@/components/reportes/barra-exportar-reporte";
import { PanelDonantes } from "@/components/ejecutivo/panel-donantes";
import { TablaReporte } from "@/components/reportes/tabla-reporte";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { requerirRol } from "@/lib/auth";
import { formatearMonto } from "@/lib/contabilidad/formato";
import { montoUsd } from "@/lib/finanzas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { cargarTableroEjecutivo } from "@/server/ejecutivo/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "executive" });

  return { title: t("title") };
}

/** La cifra es un enlace a su detalle: el foco y el radio los pone el envoltorio, no la tarjeta. */
const ENLACE = "block rounded-card outline-offset-2 focus-visible:outline-2 focus-visible:outline-marca-500";

/**
 * Resumen ejecutivo (antes «Tablero ejecutivo»): la vista de Dirección Ejecutiva y Junta. Ya NO es
 * la entrada de nadie —el inicio es `/inicio`—: vive dentro de Reportes, sin entrada en el menú, y
 * solo para `owner`. Es de lectura; cada cifra enlaza a la pantalla donde se actúa sobre ella.
 *
 * Saldos en cero tras el reinicio contable: se muestran como 0 y no se oculta
 * la tarjeta, para que la ausencia de movimientos no parezca un error de carga.
 */
export default async function PaginaResumenEjecutivo({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  const usuario = await requerirRol(["owner"]);
  // `requerirRol` deja pasar al developer: ve el resumen, pero no el dinero.
  const conDinero = usuarioTienePermiso(usuario, "contabilidad.leer");

  const t = await getTranslations({ locale, namespace: "executive" });
  // El consumo de IA salió a su propia sección (Reportes › Uso de IA): aquí estaba repetido.
  const d = await cargarTableroEjecutivo(t("charts.others"), conDinero);
  const sinDato = (nombre: string) => (nombre === "" ? t("charts.unassigned") : nombre);

  const universidades = d.porUniversidad.map((u) => ({ nombre: sinDato(u.nombre), valor: u.valor }));
  const carreras = d.porCarrera.map((c) => ({ nombre: sinDato(c.nombre), valor: c.valor }));
  const saldo = (moneda: "DOP" | "USD") => d.saldos.find((s) => s.moneda === moneda);
  const cumplimiento = d.cumplimiento;
  const nota = d.indicePromedio === null ? "—" : d.indicePromedio.toFixed(2);
  const pct = (n: number) => (d.becadosActivos > 0 ? `${Math.round((100 * n) / d.becadosActivos)} %` : "—");

  return (
    <PageContainer className="space-y-6 md:space-y-8">
      <PageHeader title={t("title")} />
      {/* Resumen sigue siendo el tablero ejecutivo (regla 15); sus tablas se exportan con la misma barra que el resto. */}
      <div className="no-imprimir rounded-card border border-linea bg-card px-4 py-3">
        <BarraExportarReporte titulo={t("title")} />
      </div>

      <h2 className="text-section font-semibold text-tinta">{t("sections.scholars")}</h2>
      <section aria-label={t("sections.scholars")} className="-mt-3 grid grid-cols-2 gap-3 md:-mt-5 md:gap-4 lg:grid-cols-3">
        <Link href="/estudiantes/expedientes" className={ENLACE}>
          <StatCard etiqueta={t("kpi.activeScholars")} valor={d.becadosActivos} icono={GraduationCap} acento />
        </Link>
        <StatCard etiqueta={t("kpi.avgIndex")} valor={nota} icono={TrendingUp} />
        <Link href="/estudiantes/en-riesgo" className={ENLACE}>
          <StatCard etiqueta={t("kpi.atRisk")} valor={d.enRiesgo} icono={AlertTriangle} />
        </Link>
        <Link href="/estudiantes/becas" className={ENLACE}>
          <StatCard etiqueta={t("kpi.noSponsor")} valor={d.sinPatrocinador} icono={UserX} />
        </Link>
        <Link href="/solicitudes" className={ENLACE}>
          <StatCard etiqueta={t("kpi.pendingDirection")} valor={d.solicitudesDireccion} icono={Gavel} />
        </Link>
        <Link href="/patrocinadores" className={ENLACE}>
          <StatCard etiqueta={t("kpi.activeSponsors")} valor={d.patrocinadoresActivos} icono={HeartHandshake} />
        </Link>
      </section>

      {conDinero && (
        <>
          {/* Los montos van en tarjetas de ancho completo en el móvil: a media columna «RD$1,234,567.89» se partiría. */}
          <h2 className="text-section font-semibold text-tinta">{t("sections.money")}</h2>
          <section aria-label={t("sections.money")} className="-mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 md:-mt-5 md:gap-4">
            <Link href="/contabilidad/bancos" className={ENLACE}>
              <StatCard etiqueta={t("kpi.bankDop")} valor={formatearMonto(saldo("DOP")?.saldo ?? 0, "DOP")} icono={Landmark} />
            </Link>
            <Link href="/contabilidad/bancos" className={ENLACE}>
              <StatCard etiqueta={t("kpi.bankUsd")} valor={formatearMonto(saldo("USD")?.saldo ?? 0, "USD")} icono={Landmark} />
            </Link>
            <Link href="/patrocinadores" className={ENLACE}>
              <StatCard etiqueta={t("kpi.monthlyPledge")} valor={montoUsd(d.aporteMensualUsd)} icono={HandCoins} />
            </Link>
          </section>
        </>
      )}

      {/* Tablas y no gráficas (dic 2026): son los datos que se leen, comparan y exportan. */}
      <h2 className="text-section font-semibold text-tinta">{t("sections.charts")}</h2>
      <div className="-mt-3 grid grid-cols-1 items-start gap-4 md:-mt-5 lg:grid-cols-2">
        <TablaReporte
          titulo={t("charts.byUniversity")}
          columnas={[{ etiqueta: t("charts.university") }, { etiqueta: t("charts.scholars"), numero: true }, { etiqueta: "%", numero: true }]}
          filas={universidades.map((u) => [u.nombre, u.valor, pct(u.valor)])}
          vacio={t("charts.empty")}
        />
        <TablaReporte
          titulo={t("charts.byCareer")}
          columnas={[{ etiqueta: t("charts.career") }, { etiqueta: t("charts.scholars"), numero: true }, { etiqueta: "%", numero: true }]}
          filas={carreras.map((c) => [c.nombre, c.valor, pct(c.valor)])}
          vacio={t("charts.empty")}
        />
        <TablaReporte
          titulo={cumplimiento.mes ? t("charts.compliance", { mes: cumplimiento.mes }) : t("charts.complianceNone")}
          columnas={[{ etiqueta: t("charts.item") }, { etiqueta: t("charts.scholars"), numero: true }]}
          filas={[
            [t("charts.service"), cumplimiento.servicio],
            [t("charts.meeting"), cumplimiento.reunion ?? "—"],
            [t("charts.registered"), cumplimiento.total],
          ]}
          vacio={t("charts.empty")}
        />
      </div>

      {conDinero && <PanelDonantes cuotas={d.cuotas} />}

    </PageContainer>
  );
}
