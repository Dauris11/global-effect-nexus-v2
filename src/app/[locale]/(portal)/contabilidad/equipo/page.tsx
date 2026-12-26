import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { EquipoContable } from "@/components/contabilidad/equipo/equipo-contable";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esContablePleno } from "@/lib/equipo-contable";
import { urlDeAvatar } from "@/lib/supabase/almacen";
import { equipoContable } from "@/server/contabilidad/equipo/consultas";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "equipoContable" }))("titulo") };
}

/** Las cuentas de contabilidad. El contable pleno crea ayudantes con accesos elegidos; los dueños, desde Usuarios. */
export default async function PaginaEquipoContable({ params }: Props) {
  const { locale } = await params;
  const usuario = await requerirPermiso("contabilidad.configurar");
  const [t, equipo, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "equipoContable" }),
    equipoContable(),
    mensajesCliente(["equipoContable", "permisosAdmin", "estados", "staff"]),
  ]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader title={t("titulo")} />
      <NextIntlClientProvider messages={mensajes}>
        <EquipoContable equipo={equipo.map((p) => ({ ...p, foto: urlDeAvatar(p.foto) }))} yoId={usuario.id} puedeManejar={esContablePleno(usuario)} />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
