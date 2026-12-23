import type { Metadata } from "next";
import { BookOpen, ChevronLeft, ChevronRight, GraduationCap, Users } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { LogoUniversidad } from "@/components/universidades/logo-universidad";
import { ArchivosAcademicos } from "@/components/universidades/archivos-academicos";
import { FormCarrera, FormUniversidad } from "@/components/universidades/formularios";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { textoDePuntos } from "@/lib/indice-academico";
import { usuarioTienePermiso } from "@/lib/rbac";
import { archivosAcademicos, carrerasDeUniversidad, universidadPorId } from "@/server/universidades/consultas";
import { parametros } from "@/server/parametros/consultas";

import { Paginado } from "@/components/app/paginado";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const u = UUID.test(id) ? await universidadPorId(id) : null;

  return { title: u?.siglas ?? "—" };
}

/** Una universidad: su régimen y sus carreras. Cada carrera lleva a sus pénsums. */
export default async function PaginaUniversidad({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const usuario = await requerirPermiso("catalogo.leer");
  const universidad = UUID.test(id) ? await universidadPorId(id) : null;

  if (!universidad) notFound();

  const [t, te, carreras, mensajes, reglamentos, valores] = await Promise.all([
    getTranslations({ locale, namespace: "catalog" }),
    getTranslations({ locale, namespace: "export" }),
    carrerasDeUniversidad(id),
    mensajesCliente(["catalog"]),
    archivosAcademicos("universidad", id),
    parametros(),
  ]);
  const puedeEscribir = usuarioTienePermiso(usuario, "catalogo.escribir");

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        title={`${universidad.siglas} · ${universidad.nombre}`}
        secondaryActions={
          <>
            {usuarioTienePermiso(usuario, "expedientes.leer") && (
              <MenuExportar
                documentos={[
                  { tipo: "estudiantes-universidad", etiqueta: te("docs.studentsUniversity"), params: { id: universidad.id } },
                  { tipo: "notas-universidad", etiqueta: te("docs.gradesUniversity"), params: { id: universidad.id } },
                ]}
              />
            )}
            {usuarioTienePermiso(usuario, "academico.leer") && (
              <Button asChild variant="outline" size="sm">
                <Link href="/academico/calificaciones">
                  <BookOpen className="size-4" />
                  {t("gradesLink")}
                </Link>
              </Button>
            )}
            {usuarioTienePermiso(usuario, "expedientes.leer") && (
              <Button asChild variant="outline" size="sm">
                <Link href="/estudiantes/expedientes">
                  <Users className="size-4" />
                  {t("recordsLink")}
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/academico/universidades">
                <ChevronLeft className="size-4" />
                {t("back")}
              </Link>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <LogoUniversidad siglas={universidad.siglas} url={universidad.logo} className="size-14" />
        <Badge variant="neutra">{t(`regime.${universidad.regimen}`)}</Badge>
        {!universidad.activa && <Badge variant="neutra">{t("status.inactive")}</Badge>}
        <Badge variant={universidad.reglas_confirmadas ? "marca" : "neutra"}>
          {universidad.reglas_confirmadas ? t("rules.confirmedBadge") : t("rules.pendingBadge")}
        </Badge>
      </div>

      <p className="texto-meta">
        {t("rules.summary", {
          points: textoDePuntos(universidad.puntos_por_letra),
          min: universidad.letra_minima_aprobar,
          withdrawn: universidad.retirada_cuenta_en_divisor ? t("rules.withdrawnYes") : t("rules.withdrawnNo"),
          rounding: universidad.redondeo_indice === "truncar" ? t("rules.truncate", { n: universidad.decimales_indice }) : t("rules.round", { n: universidad.decimales_indice }),
          decimals: t("rules.decimalsValue", { n: universidad.decimales_indice }),
          repeated: t(`rules.repeatedRule.${universidad.repetidas_indice}`),
        })}
      </p>

      <p className="texto-meta">
        {universidad.creditos_maximos_periodo
          ? t("regulation.credits", { n: universidad.creditos_maximos_periodo })
          : t("regulation.creditsGeneral", { n: Number(valores["becas.creditos_maximos_cuatrimestre"]) })}
        {universidad.reglamento_actualizado && ` · ${t("regulation.sinceShown", { fecha: universidad.reglamento_actualizado })}`}
      </p>

      <SeccionReglamento
        titulo={t("regulation.title")}
        tituloRequisitos={t("regulation.graduation")}
        requisitos={universidad.requisitos_graduacion}
        resumen={universidad.reglamento_resumen}
      />

      <NextIntlClientProvider messages={mensajes}>
        <section className="space-y-2">
          <h2 className="texto-titulo-seccion">{t("regulation.pdfTitle")}</h2>
          <ArchivosAcademicos destino="universidad" id={id} archivos={reglamentos} tipos={["reglamento_pdf"]} puedeEscribir={puedeEscribir} />
        </section>
      </NextIntlClientProvider>

      {puedeEscribir && (
        <NextIntlClientProvider messages={mensajes}>
          <div className="flex flex-wrap gap-2">
            <FormCarrera universidadId={id} />
            <FormUniversidad universidad={universidad} />
          </div>
        </NextIntlClientProvider>
      )}

      <h2 className="texto-titulo-seccion">{t("career.title")}</h2>
      {carreras.length === 0 ? (
        <EmptyState icon={GraduationCap} title={t("career.empty")} readOnly />
      ) : (
        <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
          <Paginado como="item">{carreras.map((c) => (
            <li key={c.id}>
              <Link href={`/academico/universidades/carreras/${c.id}`} className="flex items-center gap-3 p-4 hover:bg-muted">
                <span className="min-w-0 flex-1 font-semibold">{c.nombre}</span>
                <span className="texto-meta hidden sm:block">
                  {t("career.counts", { pensums: c.pensums, students: c.estudiantes })}
                </span>
                {!c.activa && <Badge variant="neutra">{t("status.inactive")}</Badge>}
                <ChevronRight className="size-4 shrink-0 text-tinta-3" />
              </Link>
            </li>
          ))}</Paginado>
        </ul>
      )}
    </div>
  );
}

/** Requisitos de graduación y resumen del reglamento, tal como los dejó coordinación. */
function SeccionReglamento({
  titulo,
  tituloRequisitos,
  requisitos,
  resumen,
}: {
  titulo: string;
  tituloRequisitos: string;
  requisitos: string | null;
  resumen: string | null;
}) {
  if (!requisitos && !resumen) return null;

  return (
    <section className="space-y-3 rounded-card border border-linea bg-card p-4">
      {resumen && (
        <div className="space-y-1">
          <h2 className="texto-titulo-seccion">{titulo}</h2>
          <p className="text-body whitespace-pre-line text-tinta-2">{resumen}</p>
        </div>
      )}
      {requisitos && (
        <div className="space-y-1">
          <h3 className="text-label font-semibold text-tinta">{tituloRequisitos}</h3>
          <p className="text-body whitespace-pre-line text-tinta-2">{requisitos}</p>
        </div>
      )}
    </section>
  );
}
