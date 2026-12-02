import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { GestionMateriales } from "@/components/academias/gestion-materiales";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { esTipoMaterialAcademia, TIPOS_MATERIAL_ACADEMIA } from "@/lib/academias";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { academiasParaSelector, materialesDeAcademias } from "@/server/academias/consultas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "modules" });

  return { title: t("academyMaterials.title") };
}

/**
 * Materiales de las academias: guías, presentaciones, vídeos y enlaces.
 *
 * `academico.leer` para entrar y `academico.escribir` para subir, editar o eliminar.
 * Rediseñado bajo `docs/ux-rules.md`: `PageHeader`, `FilterBar` en vivo sin botón
 * Aplicar, `SidePanelForm` y `EmptyState`.
 */
export default async function PaginaAcademiasMateriales({
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; academia?: string; tipo?: string }>;
}) {
  const { q, academia, tipo } = await searchParams;
  const usuario = await requerirPermiso("academico.leer");

  const busqueda = (q ?? "").trim().slice(0, 80);
  const academiaOk = academia && UUID.test(academia) ? academia : null;
  const tipoOk = tipo && esTipoMaterialAcademia(tipo) ? tipo : null;
  const filtro = { busqueda, academiaId: academiaOk, tipo: tipoOk };
  const hayFiltro = Boolean(busqueda || academiaOk || tipoOk);

  const [materiales, todos, academias, mensajes] = await Promise.all([
    materialesDeAcademias(filtro),
    hayFiltro ? materialesDeAcademias({}) : Promise.resolve(null),
    academiasParaSelector(),
    mensajesCliente(["academies", "appUi", "estados", "nav"]),
  ]);

  const baseConteos = todos ?? materiales;
  const conteosTipo = Object.fromEntries(
    TIPOS_MATERIAL_ACADEMIA.map((valor) => [
      valor,
      baseConteos.filter((m) => m.tipo === valor).length,
    ]),
  ) as Record<(typeof TIPOS_MATERIAL_ACADEMIA)[number], number>;

  return (
    <NextIntlClientProvider messages={mensajes}>
      <GestionMateriales
        materiales={materiales}
        academias={academias}
        conteosTipo={conteosTipo}
        totalSinFiltro={baseConteos.length}
        puedeEscribir={usuarioTienePermiso(usuario, "academico.escribir")}
        puedeVerHub={usuarioTienePermiso(usuario, "habitudes.recursos.leer")}
        hayFiltro={hayFiltro}
      />
    </NextIntlClientProvider>
  );
}
