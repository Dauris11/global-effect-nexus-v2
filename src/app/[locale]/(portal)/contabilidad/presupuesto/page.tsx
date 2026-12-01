import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaPresupuestosGenerales } from "@/components/contabilidad/presupuesto/vista-presupuestos-generales";
import { TarjetaGraficoPresupuestoVsEjecutado } from "@/components/contabilidad/reportes/panel-graficos-contabilidad";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarPresupuestosGenerales } from "@/server/contabilidad/presupuesto/consultas";
import { obtenerPresupuestosGraficoContable } from "@/server/contabilidad/reportes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.presupuesto" });
  return { title: t("titulo") };
}

export default async function PaginaPresupuesto() {
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");
  const anioActual = Number(claveDia().slice(0, 4)) || 2026;

  const [generales, graficosPresupuesto, mensajes] = await Promise.all([
    listarPresupuestosGenerales(),
    obtenerPresupuestosGraficoContable(anioActual),
    mensajesCliente(["contab", "estados", "common"]),
  ]);

  return (
    <PageContainer className="animate-entrada max-w-7xl space-y-6">
      <NextIntlClientProvider messages={mensajes}>
        <VistaPresupuestosGenerales
          generales={generales}
          anioActual={anioActual}
          puedeRegistrar={puedeRegistrar}
        />

        {generales.length > 0 && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <TarjetaGraficoPresupuestoVsEjecutado
              categoria="gasto"
              presupuestoTitulo={graficosPresupuesto.presupuestoTitulo}
              areas={graficosPresupuesto.gastosPresupuesto.areas}
              totalPresupuestado={graficosPresupuesto.gastosPresupuesto.totalPresupuestado}
              totalEjecutado={graficosPresupuesto.gastosPresupuesto.totalEjecutado}
            />
            <TarjetaGraficoPresupuestoVsEjecutado
              categoria="ingreso"
              presupuestoTitulo={graficosPresupuesto.presupuestoTitulo}
              areas={graficosPresupuesto.ingresosPresupuesto.areas}
              totalPresupuestado={graficosPresupuesto.ingresosPresupuesto.totalPresupuestado}
              totalEjecutado={graficosPresupuesto.ingresosPresupuesto.totalEjecutado}
            />
          </div>
        )}
      </NextIntlClientProvider>
    </PageContainer>
  );
}
