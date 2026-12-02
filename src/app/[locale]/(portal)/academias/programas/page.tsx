import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { GestionProgramas } from "@/components/academias/gestion-programas";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { esEstadoAcademia, esTipoAcademia } from "@/lib/academias";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { catalogoAcademias } from "@/server/academias/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "modules" });

  return { title: t("academyPrograms.title") };
}

/**
 * Programas de academia: liderazgo, habilidades para la vida y lo que venga.
 *
 * `academico.leer` para entrar y `academico.escribir` para crear, editar o eliminar.
 * Rediseñado bajo `docs/ux-rules.md`: `PageHeader`, `FilterBar` en vivo sin botón
 * Aplicar, `StatusBadge`, `SidePanelForm` y `EmptyState`.
 */
export default async function PaginaAcademiasProgramas({
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; tipo?: string; estado?: string }>;
}) {
  const { q, tipo, estado } = await searchParams;
  const usuario = await requerirPermiso("academico.leer");

  const busqueda = (q ?? "").trim().slice(0, 80);
  const tipoOk = tipo && esTipoAcademia(tipo) ? tipo : null;
  const estadoOk = estado && esEstadoAcademia(estado) ? estado : null;
  const filtro = { busqueda, tipo: tipoOk, estado: estadoOk };
  const hayFiltro = Boolean(busqueda || tipoOk || estadoOk);

  const [academias, todas, mensajes] = await Promise.all([
    catalogoAcademias(filtro),
    hayFiltro ? catalogoAcademias({}) : Promise.resolve(null),
    mensajesCliente(["academies", "appUi", "estados", "nav"]),
  ]);

  const baseConteos = todas ?? academias;
  const conteosEstado = {
    activa: baseConteos.filter((a) => a.estado === "activa").length,
    planificada: baseConteos.filter((a) => a.estado === "planificada").length,
    inactiva: baseConteos.filter((a) => a.estado === "inactiva").length,
  };

  return (
    <NextIntlClientProvider messages={mensajes}>
      <GestionProgramas
        academias={academias}
        conteosEstado={conteosEstado}
        totalSinFiltro={baseConteos.length}
        puedeEscribir={usuarioTienePermiso(usuario, "academico.escribir")}
        puedeVerHub={usuarioTienePermiso(usuario, "habitudes.recursos.leer")}
        hayFiltro={hayFiltro}
      />
    </NextIntlClientProvider>
  );
}
