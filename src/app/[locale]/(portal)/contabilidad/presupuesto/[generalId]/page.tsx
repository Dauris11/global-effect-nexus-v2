import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { VistaPresupuestoGeneral } from "@/components/contabilidad/presupuesto/vista-presupuesto-general";
import { TarjetaGraficoPresupuestoVsEjecutado } from "@/components/contabilidad/reportes/panel-graficos-contabilidad";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esUuid } from "@/lib/contabilidad/formato";
import { usuarioTienePermiso } from "@/lib/rbac";
import { obtenerPresupuestoGeneral } from "@/server/contabilidad/presupuesto/consultas";
import { obtenerPresupuestosGraficoContable } from "@/server/contabilidad/reportes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; generalId: string }>;
}): Promise<Metadata> {
  const { locale, generalId } = await params;
  const [t, general] = await Promise.all([
    getTranslations({ locale, namespace: "contab.presupuesto" }),
    esUuid(generalId) ? obtenerPresupuestoGeneral(generalId) : Promise.resolve(null),
  ]);
  return { title: general ? `${general.titulo} (${general.anio})` : t("titulo") };
}

export default async function PaginaPresupuestoGeneral({
  params,
}: {
  params: Promise<{ locale: string; generalId: string }>;
}) {
  const { generalId } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");
  if (!esUuid(generalId)) notFound();

  const [general, graficosPresupuesto, mensajes] = await Promise.all([
    obtenerPresupuestoGeneral(generalId),
    obtenerPresupuestosGraficoContable(undefined, generalId),
    mensajesCliente(["contab", "estados", "common"]),
  ]);
  if (!general) notFound();

  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  return (
    <PageContainer className="animate-entrada max-w-7xl space-y-6">
      <NextIntlClientProvider messages={mensajes}>
        <VistaPresupuestoGeneral general={general} puedeRegistrar={puedeRegistrar} />

        {(general.presupuestoGastoId || general.presupuestoIngresoId) && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {general.presupuestoGastoId && (
              <TarjetaGraficoPresupuestoVsEjecutado
                categoria="gasto"
                presupuestoTitulo={graficosPresupuesto.presupuestoTitulo}
                areas={graficosPresupuesto.gastosPresupuesto.areas}
                totalPresupuestado={graficosPresupuesto.gastosPresupuesto.totalPresupuestado}
                totalEjecutado={graficosPresupuesto.gastosPresupuesto.totalEjecutado}
              />
            )}
            {general.presupuestoIngresoId && (
              <TarjetaGraficoPresupuestoVsEjecutado
                categoria="ingreso"
                presupuestoTitulo={graficosPresupuesto.presupuestoTitulo}
                areas={graficosPresupuesto.ingresosPresupuesto.areas}
                totalPresupuestado={graficosPresupuesto.ingresosPresupuesto.totalPresupuestado}
                totalEjecutado={graficosPresupuesto.ingresosPresupuesto.totalEjecutado}
              />
            )}
          </div>
        )}
      </NextIntlClientProvider>
    </PageContainer>
  );
}
