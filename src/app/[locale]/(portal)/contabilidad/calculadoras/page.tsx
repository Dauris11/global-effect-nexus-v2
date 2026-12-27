import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { SuiteCalculadoras } from "@/components/contabilidad/calculadoras/suite-calculadoras";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.calculadoras" });
  return { title: t("titulo") };
}

export default async function PaginaCalculadoras({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  const t = await getTranslations({ locale, namespace: "contab.calculadoras" });

  return (
    <div className="space-y-6 animate-entrada">
      <EncabezadoPagina
        titulo={t("titulo")}
      />

      <SuiteCalculadoras puedeRegistrar={puedeRegistrar} />
    </div>
  );
}
