import type { Metadata } from "next";
import { Camera, UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { GaleriaEvidencias } from "@/components/habitudes/galeria-evidencias";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarLiceosHabitudes, listarVisitasEvidenciasHabitudes } from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes" });

  return { title: t("tabEvidences") };
}

/** Galería de evidencias de las visitas; quien tiene permiso las da por auditadas. */
export default async function PaginaEvidenciasHabitudes({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("habitudes.recursos.leer");
  const [t, visitas, liceos] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes" }),
    listarVisitasEvidenciasHabitudes(),
    listarLiceosHabitudes(),
  ]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("tabEvidences")}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            {usuarioTienePermiso(usuario, "habitudes.evidencias.subir") && (
              <Link href="/habitudes/visitas/registrar" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Camera className="size-4" aria-hidden />
                {t("tabLogVisitShort")}
              </Link>
            )}
            {usuarioTienePermiso(usuario, "expedientes.postular") && (
              <Link href="/habitudes/reclutamiento?nuevo=1" className={variantesBoton({ variant: "outline", size: "sm" })}>
                <UserPlus className="size-4" aria-hidden />
                {t("recruitment.newBtn")}
              </Link>
            )}
          </div>
        }
      />
      <GaleriaEvidencias
        visitasIniciales={visitas}
        liceos={liceos}
        puedeAuditar={usuarioTienePermiso(usuario, "habitudes.evidencias.auditar")}
      />
    </PageContainer>
  );
}
