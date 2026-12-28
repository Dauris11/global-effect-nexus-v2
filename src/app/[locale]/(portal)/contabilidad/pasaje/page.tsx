import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PanelPasaje } from "@/components/contabilidad/pasaje/panel-pasaje";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import {
  listarFondosPasaje,
  listarSolicitudesPasaje,
  opcionesOrigenFondoPasaje,
} from "@/server/contabilidad/pasaje/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.pasaje" });
  return { title: t("titulo") };
}

/**
 * Módulo «Contabilidad > Pasaje» (Etapa #3) con gestión de fondos de pasaje,
 * desglose de efectivo en entregas y cierre de fondo con asiento contable.
 */
export default async function PaginaPasajeContabilidad({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ locale }, { tab }] = await Promise.all([params, searchParams]);
  const usuario = await requerirPermiso("contabilidad.leer");

  const [datos, fondos, origenes, mensajes] = await Promise.all([
    listarSolicitudesPasaje(),
    listarFondosPasaje(),
    opcionesOrigenFondoPasaje(),
    mensajesExtra(["contab", "requests", "estados", "common"]),
  ]);

  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");
  const tabInicial = tab === "historial" ? "historial" : "solicitudes";

  return (
    <PageContainer className="animate-entrada space-y-6">
      <TextosDePantalla messages={mensajes}>
        <PanelPasaje
          solicitudes={datos.solicitudes}
          historial={datos.historial}
          fondos={fondos}
          cajasDisponibles={origenes.cajas}
          bancosDisponibles={origenes.bancos}
          puedeRegistrar={puedeRegistrar}
          tabInicial={tabInicial}
        />
      </TextosDePantalla>
    </PageContainer>
  );
}
