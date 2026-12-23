import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { ListaEnvios, NuevoEnvio } from "@/components/reportes/envios-reportes";
import { CalendarClock } from "@/components/ui/icon";
import { redirigir } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { REPORTES_ENVIABLES } from "@/lib/reportes-envio";
import { equipo } from "@/server/personal/consultas";
import { enviosProgramados, reportesQueRecibe } from "@/server/reportes/envios";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.envios" });

  return { title: t("titulo") };
}

/** Los reportes que llegan solos al correo. Cada quien ve los suyos; quien administra usuarios, los de todos. */
export default async function PaginaEnviosReportes({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await requerirUsuario();
  const mios = await reportesQueRecibe(usuario);

  if (mios.length === 0) redirigir("/reportes", locale);
  const administra = usuarioTienePermiso(usuario, "usuarios.administrar");
  const [t, tm, envios, personas, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "reports.envios" }),
    getTranslations({ locale, namespace: "reports.menu" }),
    enviosProgramados(administra ? null : usuario.id),
    administra ? equipo() : Promise.resolve([]),
    mensajesCliente(["reports"]),
  ]);
  const activas = personas.filter((p) => p.activo && p.id !== usuario.id).map((p) => ({ id: p.id, nombre: p.nombre }));
  const nuevo = <NuevoEnvio yo={usuario.id} reportes={mios.map((clave) => ({ clave, nombre: tm(clave) }))} personas={administra ? [{ id: usuario.id, nombre: usuario.nombre }, ...activas] : []} />;

  return (
    <NextIntlClientProvider messages={mensajes}>
      <PageContainer className="space-y-6">
        <PageHeader title={t("titulo")} subtitle={t("intro")} primaryAction={envios.length > 0 ? nuevo : undefined} />
        {envios.length === 0 ? <EmptyState icon={CalendarClock} title={t("vacio")} action={nuevo} readOnly /> : <ListaEnvios envios={envios} nombres={Object.fromEntries(REPORTES_ENVIABLES.map((r) => [r, tm(r)]))} />}
      </PageContainer>
    </NextIntlClientProvider>
  );
}
