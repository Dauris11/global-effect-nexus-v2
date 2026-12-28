import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { VisorOriginales } from "@/components/expedientes/papel/visor-originales";
import { LeyendoRecord } from "@/components/habitudes/precalificacion/leyendo-record";
import { PromedioMinimo } from "@/components/habitudes/precalificacion/promedio-minimo";
import { RevisarRecord } from "@/components/habitudes/precalificacion/revisar-record";
import { Button } from "@/components/ui/button";
import { FileQuestion, Mic } from "@/components/ui/icon";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { Link } from "@/i18n/navigation";
import { registrar } from "@/lib/auditoria";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { promedioCompleto } from "@/lib/precalificacion";
import { alcanceReclutamiento, puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { anioEscolar, promediosDelRecord } from "@/lib/record-liceo";
import { archivosConEnlace, precalificacionPorId } from "@/server/habitudes/precalificacion";
import { parametros } from "@/server/parametros/consultas";

const RUTA = "/habitudes/visitas/precalificacion";

export const maxDuration = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "precalificacion" });

  return { title: t("revision.titulo") };
}

/** Un estudiante en precalificación: el récord al lado de lo leído, para corregirlo y decidir. */
export default async function PaginaRevisarPrecalificacion({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const usuario = await requerirUsuario();

  if (!puedeVerReclutamiento(usuario)) await requerirPermiso("expedientes.postular");
  const { veTodo, soloLectura } = alcanceReclutamiento(usuario);
  const quien = { usuarioId: usuario.id, esDirector: veTodo };
  const [t, tr, p] = await Promise.all([
    getTranslations({ locale, namespace: "precalificacion" }),
    getTranslations({ locale, namespace: "recordLiceo" }),
    precalificacionPorId(quien, id),
  ]);
  const migas = [{ etiqueta: t("titulo"), href: RUTA }, { etiqueta: t("revision.titulo") }];

  if (!p) {
    return (
      <PageContainer className="space-y-6">
        <PageHeader title={t("revision.titulo")} breadcrumb={migas} />
        <EmptyState icon={FileQuestion} title={t("revision.noEsta")} action={<Button asChild variant="outline"><Link href={RUTA}>{t("revision.volver")}</Link></Button>} />
      </PageContainer>
    );
  }

  const [ajustes, originales, mensajes] = await Promise.all([
    parametros(),
    archivosConEnlace(p.archivos),
    mensajesExtra(["precalificacion", "expedientesPapel", "recordLiceo", "appUi"]),
    // Son las notas de un menor: queda quién las abrió.
    registrar({ usuarioId: usuario.id, accion: "precalificacion.consultada", entidad: "precalificacion", entidadId: id, datos: {} }),
  ]);
  const minimo = Number(ajustes["becas.promedio_liceo_minimo"]) || 89;
  const promedio = promedioCompleto(p.grados);

  return (
    <PageContainer className="space-y-6">
      <TextosDePantalla messages={mensajes}>
        <PageHeader
          title={p.nombre ?? t("sinNombre")}
          subtitle={[p.liceo, p.grado, p.seccion].filter(Boolean).join(" · ")}
          breadcrumb={migas}
          primaryAction={
            p.estado === "aprobado" && !soloLectura ? (
              <Button asChild>
                <Link href={`/habitudes/visitas/reclutamiento/nuevo?precalificacion=${p.id}`}>
                  <Mic aria-hidden />
                  {t("entrevistar")}
                </Link>
              </Button>
            ) : undefined
          }
        />
        <div className={originales.length > 0 ? "grid gap-6 lg:grid-cols-2" : "max-w-3xl"}>
          {originales.length > 0 && (
            <div className="lg:sticky lg:top-20 lg:self-start">
              <VisorOriginales paginas={originales} />
            </div>
          )}
          {p.estado === "aprobado" || (soloLectura && p.estado === "por_revisar") ? (
            <section className="space-y-4 rounded-card border border-linea bg-card p-4 sm:p-5">
              <StatusBadge status={p.estado === "por_revisar" && p.archivos.length === 0 && p.grados.length === 0 ? "sin_record" : p.estado} />
              {promedio !== null && <PromedioMinimo promedio={promedio} minimo={minimo} />}
              {p.grados.map((g, i) => (
                <div key={i} className="border-t border-linea pt-3">
                  <h2 className="text-label font-semibold">
                    {tr("grade", { grade: g.grado })} · {anioEscolar(g.anioInicio)} · {promediosDelRecord([g]).global?.toFixed(2)}
                  </h2>
                  <p className="text-meta">{g.centro}</p>
                  <dl className="text-body mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    {g.notas.map((n, j) => (
                      <div key={j} className="flex justify-between gap-3">
                        <dt className="min-w-0">{n.materia}</dt>
                        <dd className="font-medium tabular-nums">{n.nota}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </section>
          ) : p.estado === "por_revisar" ? (
            <RevisarRecord
              key={`${p.id}-${p.version}`}
              datos={{ id: p.id, version: p.version, nombre: p.nombre, grado: p.grado, seccion: p.seccion, liceo: p.liceo, grados: p.grados, motivo: p.motivo, archivos: p.archivos.length, sinLeer: p.archivos.some((a) => !a.leido) }}
              minimo={minimo}
              conIA={usuarioTienePermiso(usuario, "ia.usar")}
            />
          ) : (
            <LeyendoRecord id={p.id} enCola={p.estado === "por_leer" && !soloLectura} />
          )}
        </div>
      </TextosDePantalla>
    </PageContainer>
  );
}
