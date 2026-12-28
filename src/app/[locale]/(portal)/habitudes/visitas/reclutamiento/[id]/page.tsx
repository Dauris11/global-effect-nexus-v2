import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, Camera, Info, Mic, Pencil, School } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { AvatarPersona, PersonaConFoto } from "@/components/app/avatar-persona";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { HistorialEntrevistas } from "@/components/expedientes/historial-entrevistas";
import { AcademicoReclutado } from "@/components/habitudes/reclutamiento/academico-reclutado";
import { CaminoReclutado } from "@/components/habitudes/reclutamiento/camino-reclutado";
import { IndicadorCompletitud } from "@/components/habitudes/reclutamiento/completitud";
import { BotonImprimir, DecisionEntrevista, DecisionReclutado } from "@/components/habitudes/reclutamiento/decision-reclutado";
import { CondicionesDeVida } from "@/components/habitudes/reclutamiento/condiciones-vida";
import { NivelReclutado } from "@/components/habitudes/reclutamiento/nivel-reclutado";
import { ResumenFicha } from "@/components/habitudes/reclutamiento/resumen-ficha";
import { variantesBoton } from "@/components/ui/button-variantes";
import { Link } from "@/i18n/navigation";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { completitud, ESTADOS_CON_NIVEL, ESTADOS_EDITABLES, ETIQUETA_CAMPO } from "@/lib/reclutamiento";
import { PromedioMinimo } from "@/components/habitudes/precalificacion/promedio-minimo";
import { parametros } from "@/server/parametros/consultas";
import { academicoDelReclutado } from "@/server/habitudes/academico-reclutado";
import { candidatoReclutamiento, nivelDelReclutado, seguimientoDelReclutado } from "@/server/habitudes/reclutamiento";

const RUTA = "/habitudes/visitas/reclutamiento";

// Estados cuyo último motivo no se repite arriba: el alta, la entrevista aprobada, y «no_calificado», que tiene su bloque.
const SIN_MOTIVO_VISIBLE = new Set(["entrevistado", "reclutado", "no_calificado"]);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "habitudes.recruitment" });

  return { title: t("viewBtn") };
}

/**
 * La ficha del reclutado, armada como el expediente, para que el director vea TODO de un
 * vistazo antes de mandarlo a entrevista: encabezado con foto, liceo, estado y completitud;
 * lo que falta arriba; las secciones; y la decisión. Se imprime limpia para la entrevista.
 */
export default async function PaginaFichaReclutado({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;

  const usuario = await requerirUsuario();

  if (!puedeVerReclutamiento(usuario)) await requerirPermiso("expedientes.postular");
  const [t, { candidato: c, soloLectura }, mensajes, seguimiento, nivel, valores, academico] = await Promise.all([
    getTranslations({ locale, namespace: "habitudes.recruitment" }),
    candidatoReclutamiento(id),
    mensajesExtra(["records", "appUi"]),
    seguimientoDelReclutado(id),
    nivelDelReclutado(id),
    parametros(),
    academicoDelReclutado(id),
  ]);

  if (!c || !seguimiento) notFound();
  const { faltan } = completitud(c.ficha);
  const editable = !soloLectura && ESTADOS_EDITABLES.includes(c.estado);
  // El primer filtro es de Administración, que lo decide en el expediente; aquí solo lo ve quien además recluta (los dueños).
  const decide = !soloLectura && usuarioTienePermiso(usuario, "expedientes.escribir");

  return (
    <PageContainer className="max-w-4xl space-y-6">
      <PageHeader
        title={c.nombre}
        breadcrumb={[{ etiqueta: t("breadcrumb"), href: RUTA }, { etiqueta: c.nombre }]}
        secondaryActions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <BotonImprimirCliente mensajes={mensajes} />
            {editable && usuarioTienePermiso(usuario, "ia.usar") && (
              <Link href={`${RUTA}/${c.id}/editar?elly=1`} className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Mic aria-hidden />
                {t("elly.boton")}
              </Link>
            )}
            {editable && (
              <Link href={`${RUTA}/${c.id}/editar`} className={variantesBoton({ variant: "outline", size: "sm" })}>
                <Pencil aria-hidden />
                {t("editBtn")}
              </Link>
            )}
          </div>
        }
      />

      <section className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-6 print:shadow-none">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <AvatarPersona nombre={c.nombre} url={c.foto} tamano="lg" className="size-16" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={c.estado} />
              <IndicadorCompletitud llenos={c.llenos} total={c.total} />
            </div>
            <div className="text-meta flex flex-wrap items-center gap-x-4 gap-y-1.5 text-tinta-2">
              {c.liceo_nombre && (
                <span className="inline-flex items-center gap-1.5">
                  <School aria-hidden className="size-4" />
                  {c.grado ? `${c.liceo_nombre} · ${t("gradeSection", { grade: c.grado, section: c.seccion ?? "A" })}` : c.liceo_nombre}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden className="size-4" />
                {t("recruitedOn", { date: c.creado })}
              </span>
              {c.visita_fecha && (
                <span className="inline-flex items-center gap-1.5">
                  <Camera aria-hidden className="size-4" />
                  {t("fromVisit", { date: c.visita_fecha })}
                </span>
              )}
            </div>
            {c.promedio_liceo !== null && <PromedioMinimo promedio={c.promedio_liceo} minimo={Number(valores["becas.promedio_liceo_minimo"]) || 89} />}
            {c.reclutado_por_nombre && (
              <PersonaConFoto nombre={c.reclutado_por_nombre} url={c.reclutador_foto} tamano="sm" secundario={t("recruiterRole")} />
            )}
          </div>
        </div>

        {(c.filtro_por_nombre || c.validado_por_nombre || (c.motivo_decision && !SIN_MOTIVO_VISIBLE.has(c.estado))) && (
          <dl className="text-meta mt-4 grid gap-2 border-t border-linea pt-3 sm:grid-cols-2">
            {c.filtro_por_nombre && c.filtro_en && <div><dt className="sr-only">{t("decisionTitle")}</dt><dd>{t("filteredBy", { name: c.filtro_por_nombre, date: c.filtro_en })}</dd></div>}
            {c.validado_por_nombre && c.validado_en && <div><dt className="sr-only">{t("decisionTitle")}</dt><dd>{t("validatedBy", { name: c.validado_por_nombre, date: c.validado_en })}</dd></div>}
            {c.motivo_decision && !SIN_MOTIVO_VISIBLE.has(c.estado) && (
              <div className="sm:col-span-2">
                <dt className="font-semibold text-tinta">{t("decisionReason")}</dt>
                <dd className="whitespace-pre-wrap">{c.motivo_decision}</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {faltan.length > 0 && (
        <div className="flex items-start gap-3 rounded-card bg-marca-50 p-4 text-marca-700 print:border print:border-tinta print:bg-transparent print:text-tinta">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <p className="text-label font-semibold">{t("missingTitle", { count: faltan.length })}</p>
            <p className="text-meta mt-1">
              {faltan.map((f) => (f === "familia" ? t("keyFamily") : t(`fields.${ETIQUETA_CAMPO[f]}`))).join(" · ")}
            </p>
          </div>
        </div>
      )}

      {/* No calificó en la entrevista: motivo y nota a la vista (y en la impresión, que es el informe para el joven). */}
      {c.estado === "no_calificado" && c.descalificacion_motivo && (
        <section className="rounded-card border border-linea bg-card p-4 shadow-card sm:p-5 print:shadow-none">
          <h2 className="text-label font-semibold text-tinta">{t("disqualifiedTitle")}</h2>
          <dl className="text-meta mt-2 space-y-1.5">
            <div className="flex gap-2">
              <dt className="font-medium text-tinta">{t("disqualifyReason")}:</dt>
              <dd>{t(`motivos.${c.descalificacion_motivo}`)}</dd>
            </div>
            {c.descalificacion_nota && (
              <div>
                <dt className="font-medium text-tinta">{t("disqualifyNote")}</dt>
                <dd className="whitespace-pre-wrap">{c.descalificacion_nota}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {/* La entrevista la decide quien la hizo: la lista ya solo le trae sus fichas (o todas, al director). */}
      {!soloLectura && c.estado === "entrevistado" && (
        <TextosDePantalla messages={mensajes}>
          <DecisionEntrevista id={c.id} nombre={c.nombre} condiciones={<CondicionesDeVida ficha={c.ficha} />} />
        </TextosDePantalla>
      )}

      {(nivel || ESTADOS_CON_NIVEL.includes(c.estado)) && (
        <TextosDePantalla messages={mensajes}>
          <NivelReclutado id={c.id} valor={nivel} editable={!soloLectura && ESTADOS_CON_NIVEL.includes(c.estado)} />
        </TextosDePantalla>
      )}

      {decide && c.estado === "reclutado" && (
        <TextosDePantalla messages={mensajes}>
          <DecisionReclutado id={c.id} nombre={c.nombre} />
        </TextosDePantalla>
      )}

      {academico && <AcademicoReclutado datos={academico} locale={locale} />}

      <CaminoReclutado locale={locale} estado={c.estado} creado={c.creado} etapas={seguimiento.etapas} />

      <ResumenFicha ficha={c.ficha} liceoNombre={c.liceo_nombre} />

      <HistorialEntrevistas locale={locale} entrevistas={seguimiento.entrevistas} />
    </PageContainer>
  );
}

/** El botón de imprimir es cliente y necesita sus textos. */
function BotonImprimirCliente({ mensajes }: { mensajes: Awaited<ReturnType<typeof mensajesExtra>> }) {
  return (
    <TextosDePantalla messages={mensajes}>
      <BotonImprimir />
    </TextosDePantalla>
  );
}
