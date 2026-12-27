import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { AvanceGrupos } from "@/components/expedientes/papel/avance-grupos";
import { AbrirRegistro, EnlacesGrupo } from "@/components/expedientes/registro/enlaces-grupo";
import { SolicitudesRegistro } from "@/components/expedientes/registro/solicitudes-registro";
import { UserCheck } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { avancePorGrupo } from "@/server/expedientes/borradores";
import { parametros } from "@/server/parametros/consultas";
import { enlacesDeRegistro, solicitudesPorAtender } from "@/server/registro/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "registroGrupo.equipo" });

  return { title: t("titulo") };
}

/** Registro por grupo (0245): el enlace de cada grupo, quién espera acceso y cuántos van. */
export default async function PaginaRegistroPorGrupo({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await requerirPermiso("expedientes.escribir");
  // Dar acceso es además administrar usuarios: sin eso solo se ve el avance.
  const aprueba = usuarioTienePermiso(usuario, "usuarios.administrar");
  const [t, enlaces, solicitudes, avance, ajustes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "registroGrupo.equipo" }),
    aprueba ? enlacesDeRegistro() : [],
    aprueba ? solicitudesPorAtender() : [],
    avancePorGrupo(),
    parametros(),
    mensajesCliente(["registroGrupo", "expedientesPapel"]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <div className="animate-entrada space-y-6">
        <PageHeader title={t("titulo")} primaryAction={aprueba && <AbrirRegistro grupoActual={Number(ajustes["becas.grupo_actual"]) || 10} />} />

        {enlaces.length > 0 && (
          <section aria-labelledby="registro-enlaces" className="space-y-3">
            <h2 id="registro-enlaces" className="text-section font-semibold text-tinta">{t("enlaces")}</h2>
            <EnlacesGrupo enlaces={enlaces} />
          </section>
        )}

        {aprueba && (
          <section aria-labelledby="registro-solicitudes" className="space-y-3">
            <h2 id="registro-solicitudes" className="text-section font-semibold text-tinta">{t("solicitudes")}</h2>
            {solicitudes.length > 0 ? <SolicitudesRegistro solicitudes={solicitudes} /> : <EmptyState icon={UserCheck} title={t("vacia")} description={t(enlaces.length > 0 ? "vaciaConEnlace" : "vaciaSinEnlace")} readOnly />}
          </section>
        )}

        <section aria-labelledby="registro-avance" className="space-y-3">
          <h2 id="registro-avance" className="text-section font-semibold text-tinta">{t("avance")}</h2>
          <AvanceGrupos grupos={avance} puedeEscribir />
        </section>
      </div>
    </NextIntlClientProvider>
  );
}
