import type { Metadata } from "next";
import { Suspense } from "react";
import { UserPlus } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { ListaReclutados } from "@/components/habitudes/reclutamiento/lista-reclutados";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link, redirect } from "@/i18n/navigation";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import { coincideNombre } from "@/lib/coincide-nombre";
import { datosReclutamientoHabitudes } from "@/server/habitudes/reclutamiento";

const ESTADOS = ["entrevistado", "reclutado", "postulado", "academia_liderazgo", "activo", "retirado", "no_calificado"] as const;
const PRECALIFICAR = "/habitudes/visitas/precalificacion";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment" });

  return { title: t("title") };
}


/**
 * Reclutamiento, dentro de Visitas: el profesor ve las fichas que él reclutó; el director
 * (`habitudes.supervisar`) las ve todas y filtra por liceo y profesor. Los filtros viven en la URL
 * (FilterBar) y se aplican aquí, en el servidor.
 */
export default async function PaginaReclutamientoHabitudes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ nuevo?: string; liceo?: string; estado?: string; profesor?: string; q?: string }>;
}) {
  const { locale } = await params;
  const filtros = await searchParams;

  if (!puedeVerReclutamiento(await requerirUsuario())) await requerirPermiso("expedientes.postular");
  // Enlaces viejos (avisos ya enviados) abrían el diálogo con `?nuevo=1`: hoy es una página.
  if (filtros.nuevo === "1") {
    redirect({ href: filtros.liceo ? `${PRECALIFICAR}?liceo=${encodeURIComponent(filtros.liceo)}` : PRECALIFICAR, locale });
  }

  const [t, te, datos, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    getTranslations({ locale, namespace: "estados" }),
    datosReclutamientoHabitudes(),
    mensajesExtra(["records", "estados", "appUi"]),
  ]);
  const { candidatos, esDirector, soloLectura } = datos;

  const liceos = [...new Map(candidatos.filter((c) => c.liceo_id).map((c) => [c.liceo_id!, c.liceo_nombre ?? ""])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }));
  const profesores = [...new Map(candidatos.filter((c) => c.reclutado_por).map((c) => [c.reclutado_por!, c.reclutado_por_nombre ?? ""])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }));

  const q = filtros.q?.trim() ?? "";
  // Los chips cuentan dentro de liceo, profesor y búsqueda: el número dice cuántos verá al pulsarlo.
  const base = candidatos.filter(
    (c) =>
      (!filtros.liceo || c.liceo_id === filtros.liceo) &&
      (!esDirector || !filtros.profesor || c.reclutado_por === filtros.profesor) &&
      (!q || coincideNombre([c.nombre, c.liceo_nombre, c.reclutado_por_nombre].filter(Boolean).join(" "), q)),
  );
  const visibles = base.filter((c) => !filtros.estado || c.estado === filtros.estado);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={esDirector ? t("subtitleDirector") : t("subtitleTeacher")}
        primaryAction={
          soloLectura ? undefined : (
            <Link href={PRECALIFICAR} className={variantesBoton({ size: "sm" })}>
              <UserPlus aria-hidden />
              {t("prequalifyBtn")}
            </Link>
          )
        }
      />
      <TextosDePantalla messages={mensajes}>
        <Suspense>
          <FilterBar
            placeholder={t("searchPlaceholder")}
            totalChips={base.length}
            chips={ESTADOS.map((e) => ({ value: e, label: te(e), count: base.filter((c) => c.estado === e).length }))}
            selectores={[
              { param: "liceo", label: t("filters.school"), todos: t("filters.allSchools"), opciones: liceos },
              ...(esDirector ? [{ param: "profesor", label: t("filters.teacher"), todos: t("filters.allTeachers"), opciones: profesores }] : []),
            ]}
          />
        </Suspense>
        {visibles.length > 0 ? (
          <ListaReclutados candidatos={visibles} />
        ) : candidatos.length > 0 || soloLectura ? (
          <EmptyState icon={UserPlus} title={t(candidatos.length > 0 ? "emptyFiltered" : "emptyTitle")} readOnly />
        ) : (
          <EmptyState
            icon={UserPlus}
            title={t("emptyTitle")}
            description={t("emptyDesc")}
            action={
              <Link href={PRECALIFICAR} className={variantesBoton({ size: "sm" })}>
                <UserPlus aria-hidden />
                {t("prequalifyBtn")}
              </Link>
            }
          />
        )}
      </TextosDePantalla>
    </PageContainer>
  );
}
