import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { FormularioVisita } from "@/components/habitudes/formulario-visita";
import { redirect } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { claveDia } from "@/lib/fechas";
import { listarLiceosHabitudes } from "@/server/habitudes/consultas";
import { visitaPropiaAbierta } from "@/server/habitudes/visita-propia";
import { NextIntlClientProvider } from "next-intl";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes" });

  return { title: t("tabLogVisit") };
}

/** Registrar visita (o, con `?visita=`, terminar un borrador propio o añadirle fotos): cuatro campos y «Más detalles», hecho para el celular. */
export default async function PaginaRegistrarVisita({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ visita?: string }>;
}) {
  const [{ locale }, { visita: visitaId }] = await Promise.all([params, searchParams]);
  const usuario = await requerirPermiso("habitudes.evidencias.subir");
  const visita = visitaId && /^[0-9a-f-]{36}$/i.test(visitaId) ? await visitaPropiaAbierta(visitaId, usuario.id) : null;

  // Ya auditada o de otra persona: un formulario vacío haría creer que se está completando esa visita.
  if (visitaId && !visita) redirect({ href: "/habitudes/evidencias", locale });

  const [t, liceos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes" }),
    listarLiceosHabitudes(),
    mensajesCliente(["habitudes"]),
  ]);

  return (
    <PageContainer className="max-w-2xl space-y-6">
      <PageHeader title={visita?.estado === "completada" ? t("visitForm.addPhotos") : t("tabLogVisit")} />
      <NextIntlClientProvider messages={mensajes}>
        <FormularioVisita key={visita?.id ?? "nueva"} liceos={liceos} hoy={claveDia()} visita={visita} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
