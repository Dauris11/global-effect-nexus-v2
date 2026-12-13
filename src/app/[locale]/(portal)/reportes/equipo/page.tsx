import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { EncabezadoReporte } from "@/components/reportes/encabezado-reporte";
import { NextIntlClientProvider } from "next-intl";

import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { GraficasPersonal } from "@/components/personal/graficas-personal";
import { requerirPermiso } from "@/lib/auth";
import { cifrasEquipo, repartoPorRol } from "@/server/personal/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.menu" });

  return { title: t("equipo") };
}

/** Reportes › Equipo: estado de cuentas y reparto por rol, en tablas exportables con barras de apoyo. */
export default async function ReporteEquipo({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requerirPermiso("usuarios.administrar");
  const [t, tr, tRoles, cifras, reparto, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "staff" }),
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "roles" }),
    cifrasEquipo(),
    repartoPorRol(),
    mensajesCliente(["reports"]),
  ]);

  return (
    <PageContainer className="space-y-6">
      <EncabezadoReporte
        titulo={tr("menu.equipo")}
        intro={tr("intro.equipo")}
      />
      <NextIntlClientProvider messages={mensajes}>
        <GraficasPersonal
          cuentas={{
            conAcceso: Math.max(0, cifras.activas - cifras.sin_entrar),
            sinAcceso: cifras.sin_entrar,
            inactivas: cifras.inactivas,
            total: cifras.total,
          }}
          roles={reparto.map((fila) => ({
            nombre: tRoles(fila.rol),
            valor: fila.total,
          }))}
          etiquetas={{
            tituloCuentas: t("chartAccountsTitle"),
            conAcceso: t("chartActiveWithLogin"),
            sinAcceso: t("stats.neverSignedIn"),
            inactivas: t("stats.inactive"),
            tituloRoles: t("roles"),
            vacio: t("chartEmpty"),
            columnaCuenta: tr("col.cuenta"),
            columnaRol: tr("col.rol"),
            columnaPersonas: tr("col.personas"),
          }}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
