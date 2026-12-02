import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { EditorEscalaIsr } from "@/components/contabilidad/nomina/configuracion/editor-escala-isr";
import { FormularioTasasTss } from "@/components/contabilidad/nomina/configuracion/formulario-tasas-tss";
import { FormularioTiposNomina } from "@/components/contabilidad/nomina/configuracion/formulario-tipos-nomina";
import { MantenimientoProgramas } from "@/components/contabilidad/nomina/configuracion/mantenimiento-programas";
import { Button } from "@/components/ui/button";
import { TooltipAyuda } from "@/components/ui/tooltip-ayuda";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { configuracionNomina } from "@/server/contabilidad/nomina/configuracion/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.nomina.config" });
  return { title: `${t("titulo")} | Portal GlobalEffect` };
}

/**
 * Nómina > Configuración (Etapa #1):
 *   1. Escala anual de ISR (editable por año, precargada con la tabla 2026)
 *   2. Tasas de Seguridad Social (AFP y SFS empleado/empleador, Riesgo laboral, INFOTEP)
 *   3. Tipos de nómina (Normal y Pascual)
 *
 * Los códigos de transacción contables (NOM_*) se configuran aparte en
 * Configuración de contabilidad (regla 18).
 */
export default async function PaginaConfiguracionNomina({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("contabilidad.nomina");
  const puedeEditar = usuarioTienePermiso(usuario, "contabilidad.configurar");
  const hoy = claveDia();

  const [t, tNomina, datos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "contab.nomina.config" }),
    getTranslations({ locale, namespace: "contab.nomina" }),
    configuracionNomina(),
    mensajesCliente(["contab", "estados", "common"]),
  ]);

  return (
    <PageContainer className="animate-entrada space-y-6">
      <div className="space-y-2">
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-tinta-2">
          <Link href="/contabilidad/nomina">
            <ChevronLeft className="size-4" />
            {tNomina("titulo")}
          </Link>
        </Button>

        <PageHeader
          title={
            <span className="inline-flex items-center gap-2">
              <span>{t("titulo")}</span>
              <TooltipAyuda texto={t("ayudaModulo")} etiqueta={t("masInformacion")} />
            </span>
          }
          subtitle={t("subtitulo")}
          secondaryActions={
            !puedeEditar ? (
              <StatusBadge status="inactivo" label={t("soloLectura")} />
            ) : undefined
          }
        />
      </div>

      <NextIntlClientProvider messages={mensajes}>
        <div className="space-y-6">
          <EditorEscalaIsr escalas={datos.escalas} puedeEditar={puedeEditar} />
          <FormularioTasasTss tasas={datos.tasas} hoy={hoy} puedeEditar={puedeEditar} />
          <FormularioTiposNomina tipos={datos.tipos} puedeEditar={puedeEditar} />
          <MantenimientoProgramas programas={datos.programas} puedeEditar={puedeEditar} />
        </div>
      </NextIntlClientProvider>
    </PageContainer>
  );
}
