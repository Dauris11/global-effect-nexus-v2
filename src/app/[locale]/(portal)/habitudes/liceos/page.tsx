import type { Metadata } from "next";
import { Camera, Images, UserPlus } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { GestionLiceos } from "@/components/habitudes/liceos/gestion-liceos";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarDocentesYEstudiantesParaAsignacion, listarLiceosHabitudes } from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("schools") };
}

/**
 * Director: los liceos de la red. Se crean y editan aquí, se asigna qué profesor da clases en
 * cada uno y se fija su ubicación exacta en el mapa. Los KPIs y el gráfico de anillo que había
 * arriba se quitaron: la Fundación dijo que no servían para decidir nada.
 */
export default async function PaginaLiceosHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.supervisar");
  const [t, th, liceos, asignacion, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "habitudes" }),
    listarLiceosHabitudes({ incluirInactivos: true }),
    listarDocentesYEstudiantesParaAsignacion(),
    // El mapa usa `common.mapa`, que no viaja con los mensajes base.
    mensajesCliente(["common"]),
  ]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("schools")}
        subtitle={th("liceosGestion.subtitulo")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {usuarioTienePermiso(usuario, "habitudes.evidencias.subir") && (
              <Link href="/habitudes/visitas/registrar" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Camera className="size-4" aria-hidden />
                {th("tabLogVisitShort")}
              </Link>
            )}
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/visitas/precalificacion" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {th("recruitment.prequalifyBtn")}
              </Link>
            )}
            <Link href="/habitudes/evidencias" className={variantesBoton({ variant: "outline", size: "sm" })}>
              <Images className="size-4" aria-hidden />
              {th("tabEvidencesShort")}
            </Link>
          </div>
        }
      />

      <NextIntlClientProvider messages={mensajes}>
        <GestionLiceos liceos={liceos} docentes={asignacion.docentes} estudiantes={asignacion.estudiantes} hoy={claveDia()} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
