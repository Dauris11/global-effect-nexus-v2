import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { ListaProfesores } from "@/components/habitudes/profesores/lista-profesores";
import { UsersRound } from "@/components/ui/icon";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { coincideNombre } from "@/lib/coincide-nombre";
import { puedeSeguirProfesores } from "@/lib/profesores-habitudes";
import { profesoresHabitudes } from "@/server/habitudes/profesores";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "profesoresHabitudes" });

  return { title: t("titulo") };
}

/** Los profesores de Habitudes y lo que ha traído cada uno, para la dirección del programa y Administración. */
export default async function PaginaProfesoresHabitudes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; liceo?: string }>;
}) {
  const [{ locale }, filtros, usuario] = await Promise.all([params, searchParams, requerirUsuario()]);

  if (!puedeSeguirProfesores(usuario)) await requerirPermiso("habitudes.supervisar");

  const [t, profesores] = await Promise.all([getTranslations({ locale, namespace: "profesoresHabitudes" }), profesoresHabitudes()]);
  const q = filtros.q?.trim() ?? "";
  const visibles = profesores.filter((p) => (!filtros.liceo || p.liceos.some((l) => l.id === filtros.liceo)) && (!q || coincideNombre(p.nombre, q)));
  const liceos = [...new Map(profesores.flatMap((p) => p.liceos.map((l) => [l.id, l.nombre] as const)))]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }));

  return (
    <PageContainer className="space-y-6">
      <PageHeader title={t("titulo")} />
      {profesores.length > 0 && (
        <Suspense fallback={null}>
          <FilterBar placeholder={t("buscar")} selectores={[{ param: "liceo", label: t("liceo"), todos: t("todosLiceos"), opciones: liceos }]} />
        </Suspense>
      )}
      {visibles.length > 0 ? (
        <ListaProfesores profesores={visibles} idioma={locale === "en" ? "en" : "es"} />
      ) : (
        <EmptyState icon={UsersRound} title={t(profesores.length > 0 ? "vacioFiltro" : "vacio")} readOnly />
      )}
    </PageContainer>
  );
}
