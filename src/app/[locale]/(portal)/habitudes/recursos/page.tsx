import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { HubRecursos } from "@/components/habitudes/hub-recursos";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esRolTotal, usuarioTienePermiso } from "@/lib/rbac";
import { listarRecursosHabitudes } from "@/server/habitudes/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes" });

  return { title: t("tabResources") };
}

/**
 * Hub de Recursos de Habitudes: buscador en vivo, categorías con iconos,
 * vista previa de materiales y carga en panel lateral (`SidePanelForm`).
 */
export default async function PaginaRecursosHabitudes() {
  const usuario = await requerirPermiso("habitudes.recursos.leer");
  const [recursos, mensajes] = await Promise.all([
    listarRecursosHabitudes(),
    mensajesCliente(["habitudes", "appUi", "nav"]),
  ]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <HubRecursos
        recursosIniciales={recursos}
        usuarioId={usuario.id}
        puedeSubir={usuarioTienePermiso(usuario, "habitudes.recursos.subir")}
        puedeSupervisar={esRolTotal(usuario.rol) || usuarioTienePermiso(usuario, "habitudes.supervisar")}
        puedeVerAcademias={usuarioTienePermiso(usuario, "academico.leer")}
        puedeRegistrarVisita={usuarioTienePermiso(usuario, "habitudes.evidencias.subir")}
        puedePostular={usuarioTienePermiso(usuario, "expedientes.postular")}
      />
    </NextIntlClientProvider>
  );
}
