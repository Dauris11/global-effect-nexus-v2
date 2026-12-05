import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { VistaFormulariosNomina } from "@/components/contabilidad/nomina/vista-formularios-nomina";
import { Button } from "@/components/ui/button";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { formatearFechaDdMmYyyy } from "@/lib/contabilidad/nomina-empleados";
import { claveDia } from "@/lib/fechas";
import { listarTiposNominaDisponibles } from "@/server/contabilidad/nomina/consultas";
import { listarFormulariosTardanzas } from "@/server/contabilidad/nomina/tardanzas/consultas";
import {
  listarBancosParaVacaciones,
  listarEmpleadosParaVacaciones,
  listarFormulariosVacaciones,
  obtenerTasasTssVigentes,
} from "@/server/contabilidad/nomina/vacaciones/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.nomina.formularios" });
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

/**
 * Nómina > Formularios: selector de formularios de personal
 * («Formulario de Vacaciones» y «Tardanzas o Permisos») con tabla unificada
 * inferior, volante imprimible, asiento anticipado (vacaciones) y anulación.
 */
export default async function PaginaFormulariosNomina({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requerirPermiso("contabilidad.nomina");

  const hoyIso = claveDia();
  const [anioStr, mesStr] = hoyIso.split("-");
  const anioActual = Number(anioStr);
  const mesActual = Number(mesStr);

  const [
    t,
    tNomina,
    empleados,
    bancos,
    formulariosVacaciones,
    formulariosTardanzas,
    tiposNomina,
    tasas,
    mensajes,
  ] = await Promise.all([
    getTranslations({ locale, namespace: "contab.nomina.formularios" }),
    getTranslations({ locale, namespace: "contab.nomina" }),
    listarEmpleadosParaVacaciones(),
    listarBancosParaVacaciones(),
    listarFormulariosVacaciones(),
    listarFormulariosTardanzas(),
    listarTiposNominaDisponibles(),
    obtenerTasasTssVigentes(hoyIso),
    mensajesCliente(["contab", "estados", "common", "appUi"]),
  ]);

  const tipoNormal = tiposNomina.find((x) => x.codigo === "normal");
  const esNominaQuincenal = tipoNormal?.frecuencia === "quincenal";

  return (
    <PageContainer className="animate-entrada space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-tinta-2">
          <Link href="/contabilidad/nomina">
            <ChevronLeft className="size-4" />
            {tNomina("titulo")}
          </Link>
        </Button>

        <PageHeader title={t("titulo")} subtitle={t("subtitulo")} />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <VistaFormulariosNomina
          empleados={empleados}
          bancos={bancos}
          formulariosVacaciones={formulariosVacaciones}
          formulariosTardanzas={formulariosTardanzas}
          esNominaQuincenal={esNominaQuincenal}
          tasas={tasas}
          fechaHoyDdMmYyyy={formatearFechaDdMmYyyy(hoyIso)}
          anioActual={anioActual}
          mesActual={mesActual}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
