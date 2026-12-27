import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { DialogoTercero } from "@/components/contabilidad/terceros/dialogo-tercero";
import { ListaTerceros } from "@/components/contabilidad/terceros/lista-terceros";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarTerceros } from "@/server/contabilidad/terceros/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "contab.terceros" });
  return { title: t("titulo") };
}

export default async function PaginaTerceros({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ filtro?: "todos" | "donantes" | "proveedores" | "empleados"; q?: string }>;
}) {
  const { locale } = await params;
  const { filtro, q } = await searchParams;

  const usuario = await requerirPermiso("contabilidad.leer");
  const puedeRegistrar = usuarioTienePermiso(usuario, "contabilidad.registrar");

  const [t, terceros] = await Promise.all([
    getTranslations({ locale, namespace: "contab.terceros" }),
    listarTerceros({ filtro, busqueda: q }),
  ]);

  return (
    <div className="space-y-6 animate-entrada">
      <EncabezadoPagina
        titulo={t("titulo")}
        acciones={puedeRegistrar && <DialogoTercero />}
      />

      <ListaTerceros terceros={terceros} puedeRegistrar={puedeRegistrar} />
    </div>
  );
}
