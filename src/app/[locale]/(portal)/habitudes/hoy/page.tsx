import type { Metadata } from "next";
import { UsersRound } from "@/components/ui/icon";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { PeriodosSinClases } from "@/components/habitudes/horario/periodos-sin-clases";
import { TarjetaProfesorHoy } from "@/components/habitudes/hoy-profesores";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { puedeSeguirProfesores } from "@/lib/profesores-habitudes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { estadoDeBloque, type EstadoBloque } from "@/lib/habitudes-horario";
import { monitoreoProfesoresHabitudes } from "@/server/habitudes/consultas";
import { bloquesDelDia, horarioDe, momentoRD, periodosSinClases } from "@/server/habitudes/horario";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  return { title: t("teachersToday") };
}

/** Chips que ayudan a la dirección a ver primero lo que pide atención. */
const CHIPS: EstadoBloque[] = ["sin_marcar", "fuera_del_liceo", "en_liceo"];

/**
 * «Profesores hoy» (dirección de Habitudes): dónde le toca estar a cada profesor hoy y si está,
 * con el estado de cada bloque calculado con la hora de La Vega. Sustituye a `/habitudes/equipo`
 * (sus KPIs y su gráfico se quitaron a pedido de la Fundación; la lista del equipo vive aquí).
 */
export default async function PaginaProfesoresHoy({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ estado?: string; q?: string }>;
}) {
  const [{ locale }, { estado, q }] = await Promise.all([params, searchParams]);
  const usuario = await requerirUsuario();

  if (!puedeSeguirProfesores(usuario)) await requerirPermiso("habitudes.supervisar");
  const gestiona = usuarioTienePermiso(usuario, "habitudes.supervisar");
  const idioma = locale === "en" ? "en" : "es";

  const [t, th, momento, profesores, bloques, horario, periodos] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "habitudes.horario" }),
    momentoRD(),
    monitoreoProfesoresHabitudes(),
    bloquesDelDia(),
    horarioDe(null),
    periodosSinClases(null),
  ]);

  const deHoy = (id: string) => bloques.filter((b) => b.profesor_id === id);
  const conEstado = (id: string, e: string) => deHoy(id).some((b) => estadoDeBloque(b, momento.hora) === e);
  const texto = (q ?? "").trim().toLowerCase();
  const visibles = profesores.filter(
    (p) =>
      (!estado || !CHIPS.includes(estado as EstadoBloque) || conEstado(p.id, estado)) &&
      (!texto || p.nombre.toLowerCase().includes(texto)),
  );

  return (
    <PageContainer className="space-y-6">
      <PageHeader title={t("teachersToday")} subtitle={th("hoySubtitulo", { dia: th(`dias.${momento.dia}`), hora: momento.hora })} />

      <Suspense fallback={null}>
        <FilterBar
          chips={CHIPS.map((c) => ({ value: c, label: th(`chips.${c}`), status: c, count: profesores.filter((p) => conEstado(p.id, c)).length }))}
          totalChips={profesores.length}
          placeholder={th("buscarProfesor")}
        />
      </Suspense>

      {visibles.length === 0 ? (
        <EmptyState icon={UsersRound} title={th("equipoVacio")} description={th("equipoVacioDesc")} readOnly />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          <Paginado como="item">{visibles.map((p) => (
            <TarjetaProfesorHoy
              key={p.id}
              profesor={p}
              bloquesHoy={deHoy(p.id)}
              horario={horario.filter((b) => b.profesor_id === p.id)}
              ahora={momento.hora}
              idioma={idioma}
            />
          ))}</Paginado>
        </ul>
      )}

      <section className="space-y-3">
        <h2 className="text-section">{th("periodos")}</h2>
        <PeriodosSinClases
          periodos={periodos}
          usuarioId={usuario.id}
          hoy={momento.fecha}
          profesores={gestiona ? profesores.map((p) => ({ id: p.id, nombre: p.nombre })) : undefined}
          soloLectura={!gestiona}
        />
      </section>
    </PageContainer>
  );
}
