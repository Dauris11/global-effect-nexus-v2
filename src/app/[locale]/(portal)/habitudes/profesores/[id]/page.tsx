import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { AvatarPersona } from "@/components/app/avatar-persona";
import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { EstudiantesDeProfesor } from "@/components/habitudes/profesores/estudiantes-profesor";
import { RUTA_PROFESORES } from "@/components/habitudes/profesores/lista-profesores";
import { variantesBoton } from "@/components/ui/button-variantes";
import { CalendarCheck, Clock, FileScan, GraduationCap, Mail, Mic, School, Users, UsersRound } from "@/components/ui/icon";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { coincideNombre } from "@/lib/coincide-nombre";
import { ESTADOS_ESTUDIANTE } from "@/lib/expedientes";
import { fechaCorta } from "@/lib/fechas";
import { estadoDeUbicacion } from "@/lib/habitudes-horario";
import { puedeSeguirProfesores, puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { horarioDe } from "@/server/habitudes/horario";
import { estudiantesDeProfesor, profesorHabitudes, visitasDeProfesor, type EstudianteDeProfesor } from "@/server/habitudes/profesores";

/** Los que abre la ficha de Reclutamiento; el resto solo tiene expediente. */
const CON_FICHA = new Set(["entrevistado", "reclutado", "postulado", "academia_liderazgo", "activo", "retirado", "no_calificado"]);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "profesoresHabitudes" });

  return { title: t("profesor") };
}

/** Un profesor de Habitudes: sus liceos y horario, los estudiantes que trajo con su situación y nivel, y sus últimas visitas. */
export default async function PaginaProfesorHabitudes({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ estado?: string; q?: string }>;
}) {
  const [{ locale, id }, filtros, usuario] = await Promise.all([params, searchParams, requerirUsuario()]);

  if (!puedeSeguirProfesores(usuario)) await requerirPermiso("habitudes.supervisar");

  const profesor = await profesorHabitudes(id);

  if (!profesor) notFound();

  const idioma = locale === "en" ? "en" : "es";
  const [t, te, th, estudiantes, visitas, horario] = await Promise.all([
    getTranslations({ locale, namespace: "profesoresHabitudes" }),
    getTranslations({ locale, namespace: "estados" }),
    getTranslations({ locale, namespace: "habitudes.horario" }),
    estudiantesDeProfesor(id),
    visitasDeProfesor(id),
    horarioDe(id),
  ]);
  const q = filtros.q?.trim() ?? "";
  const base = estudiantes.filter((e) => !q || coincideNombre([e.nombre, e.liceo].filter(Boolean).join(" "), q));
  const visibles = base.filter((e) => !filtros.estado || e.estado === filtros.estado);
  const leeExpedientes = usuarioTienePermiso(usuario, "expedientes.leer");
  const enlace = (e: EstudianteDeProfesor) =>
    leeExpedientes ? `/estudiantes/expedientes/${e.id}` : CON_FICHA.has(e.estado) ? `/habitudes/visitas/reclutamiento/${e.id}` : null;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={profesor.nombre}
        breadcrumb={[{ etiqueta: t("titulo"), href: RUTA_PROFESORES }, { etiqueta: profesor.nombre }]}
        secondaryActions={
          <div className="flex flex-wrap gap-2">
            {puedeVerReclutamiento(usuario) && (
              <Link href={`/habitudes/visitas/precalificacion?profesor=${id}`} className={variantesBoton({ variant: "outline", size: "sm" })}>
                <FileScan aria-hidden />
                {t("verPrecalificacion")}
              </Link>
            )}
            {/* Administración mira el horario en «Profesores hoy»; cambiarlo es de la dirección del programa. */}
            {usuarioTienePermiso(usuario, "habitudes.supervisar") && (
              <Link href={`/habitudes/hoy?q=${encodeURIComponent(profesor.nombre)}`} className={variantesBoton({ variant: "outline", size: "sm" })}>
                <CalendarCheck aria-hidden />
                {t("cambiarHorario")}
              </Link>
            )}
          </div>
        }
      />

      <section className="flex flex-wrap items-center gap-4 rounded-card border border-linea bg-card p-4 shadow-card sm:p-5">
        <AvatarPersona nombre={profesor.nombre} url={profesor.foto} tamano="lg" className="size-14" />
        <div className="text-body min-w-0 flex-1 space-y-1.5 text-tinta-2">
          <StatusBadge status={profesor.activo ? "activo" : "inactivo"} />
          <p className="flex items-center gap-1.5"><Mail aria-hidden className="size-4 shrink-0" /><span className="truncate">{profesor.email}</span></p>
          <p className="flex items-start gap-1.5"><School aria-hidden className="mt-0.5 size-4 shrink-0" />{profesor.liceos.map((l) => l.nombre).join(", ") || t("sinLiceo")}</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard valor={profesor.precalificacion} etiqueta={t("cifras.precalificacion")} icono={FileScan} />
        <StatCard valor={profesor.por_entrevistar} etiqueta={t("cifras.porEntrevistar")} icono={Mic} />
        <StatCard valor={profesor.en_proceso} etiqueta={t("cifras.enProceso")} icono={Users} />
        <StatCard valor={profesor.becados} etiqueta={t("cifras.becados")} icono={GraduationCap} />
      </div>

      <section className="space-y-3">
        <h2 className="text-section">{t("susEstudiantes")}</h2>
        {estudiantes.length > 0 && (
          <Suspense fallback={null}>
            <FilterBar
              placeholder={t("buscarEstudiante")}
              totalChips={base.length}
              chips={ESTADOS_ESTUDIANTE.filter((s) => estudiantes.some((e) => e.estado === s)).map((s) => ({ value: s, label: te(s), count: base.filter((e) => e.estado === s).length }))}
            />
          </Suspense>
        )}
        {visibles.length > 0 ? (
          <EstudiantesDeProfesor filas={visibles} enlace={enlace} idioma={idioma} />
        ) : (
          <EmptyState icon={UsersRound} title={t(estudiantes.length > 0 ? "sinCoincidencias" : "sinEstudiantes")} readOnly />
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-section">{t("visitas")}</h2>
          {visitas.length === 0 ? (
            <p className="text-meta">{t("sinVisitas")}</p>
          ) : (
            <ul className="divide-y divide-linea rounded-card border border-linea bg-card shadow-card">
              {visitas.map((v) => (
                <li key={v.id} className="flex items-start justify-between gap-3 p-4">
                  <span className="min-w-0">
                    <span className="text-body block font-medium break-words">{v.tema}</span>
                    <span className="text-meta block">{v.liceo} · {t("alumnos", { n: v.estudiantes })}</span>
                    <span className="text-meta mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                      <StatusBadge status={estadoDeUbicacion(v)} />
                      {t("fotos", { n: v.fotos })}
                    </span>
                  </span>
                  <span className="text-meta shrink-0 whitespace-nowrap">{fechaCorta(v.fecha, idioma)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="text-section">{t("horario")}</h2>
          {horario.length === 0 ? (
            <p className="text-meta">{t("sinHorario")}</p>
          ) : (
            <ul className="divide-y divide-linea rounded-card border border-linea bg-card shadow-card">
              {horario.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4">
                  <span className="text-body w-24 shrink-0 font-medium">{th(`dias.${b.dia_semana as 1}`)}</span>
                  <span className="text-body flex items-center gap-1 tabular-nums"><Clock aria-hidden className="size-4 text-tinta-2" />{b.hora_inicio}–{b.hora_fin}</span>
                  <span className="text-meta min-w-0 flex-1 truncate">{b.liceo_nombre}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
