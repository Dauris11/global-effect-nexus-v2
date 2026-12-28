import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { AnotarEstudiantes } from "@/components/habitudes/precalificacion/anotar-estudiantes";
import { ListaPrecalificacion, type FilaPrecalificacion } from "@/components/habitudes/precalificacion/lista-precalificacion";
import { SubirRecords } from "@/components/habitudes/precalificacion/subir-records";
import { Camera, FileScan, Info, School } from "@/components/ui/icon";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirPermiso, requerirUsuario } from "@/lib/auth";
import { coincideNombre } from "@/lib/coincide-nombre";
import { hayClaveIA, proveedorActivo } from "@/lib/modelo-ia";
import { promedioCompleto } from "@/lib/precalificacion";
import { alcanceReclutamiento, puedeVerReclutamiento } from "@/lib/profesores-habitudes";
import { usuarioTienePermiso } from "@/lib/rbac";
import { listarPrecalificaciones, liceosParaPrecalificar } from "@/server/habitudes/precalificacion";
import { visitaParaReclutar } from "@/server/habitudes/reclutamiento";
import { parametros } from "@/server/parametros/consultas";

// Subir una tanda descarga y guarda cada archivo; la lectura con IA va aparte, en su ruta.
export const maxDuration = 60;

const ESTADOS = ["sin_record", "por_leer", "por_revisar", "aprobado"] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "precalificacion" });

  return { title: t("titulo") };
}

/**
 * Precalificación (0246): los estudiantes de los liceos del profesor, con su récord de notas, antes de entrevistarlos.
 * Quien se aprueba pasa a la entrevista; quien no, se borra. El profesor ve los suyos; el director de Habitudes y Administración (solo para ver), todos.
 */
export default async function PaginaPrecalificacion({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ visita?: string; estado?: string; liceo?: string; profesor?: string; q?: string }>;
}) {
  const [{ locale }, filtros] = await Promise.all([params, searchParams]);
  const usuario = await requerirUsuario();

  if (!puedeVerReclutamiento(usuario)) await requerirPermiso("expedientes.postular");
  const { veTodo, soloLectura } = alcanceReclutamiento(usuario);
  const quien = { usuarioId: usuario.id, esDirector: veTodo };
  const leeConIA = !soloLectura && usuarioTienePermiso(usuario, "ia.usar");
  const [t, te, todas, liceos, visita, ajustes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "precalificacion" }),
    getTranslations({ locale, namespace: "estados" }),
    listarPrecalificaciones(quien),
    soloLectura ? [] : liceosParaPrecalificar(quien),
    soloLectura ? null : visitaParaReclutar(filtros.visita),
    parametros(),
    mensajesExtra(["precalificacion", "estados", "appUi"]),
  ]);

  const filas = todas.map((p) => ({
    ...p,
    // Anotado y sin nada que revisar: no es lo mismo que un récord esperando.
    estado: p.estado === "por_revisar" && p.archivos.length === 0 && p.grados.length === 0 ? "sin_record" : p.estado,
  }));
  const q = filtros.q?.trim() ?? "";
  const base = filas.filter(
    (f) =>
      (!filtros.liceo || f.liceo_id === filtros.liceo) &&
      (!quien.esDirector || !filtros.profesor || f.profesor_id === filtros.profesor) &&
      (!q || coincideNombre([f.nombre, f.liceo].filter(Boolean).join(" "), q)),
  );
  // Lo que se está leyendo cuenta como «por leer»: es la misma espera.
  const enEstado = (estado: string, e: string) => (e === "por_leer" ? estado === "por_leer" || estado === "leyendo" : estado === e);
  const visibles = base.filter((f) => !filtros.estado || enEstado(f.estado, filtros.estado));
  const opciones = (pares: [string, string][]) => [...new Map(pares)].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const lista: FilaPrecalificacion[] = visibles.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    detalle: [f.liceo, f.grado, f.seccion, quien.esDirector && f.profesor].filter(Boolean).join(" · "),
    estado: f.estado,
    motivo: f.motivo,
    promedio: promedioCompleto(f.grados),
  }));
  const puedeAnotar = liceos.length > 0 || visita !== null;

  return (
    <PageContainer className="space-y-6">
      <TextosDePantalla messages={mensajes}>
        <PageHeader
          title={t("titulo")}
          subtitle={
            visita ? (
              <span className="inline-flex items-center gap-1.5">
                <Camera aria-hidden className="size-4" />
                {t("desdeVisita", { liceo: visita.liceo_nombre, fecha: visita.fecha })}
              </span>
            ) : (
              t(quien.esDirector ? "subtituloDirector" : "subtitulo")
            )
          }
          secondaryActions={puedeAnotar ? <AnotarEstudiantes liceos={liceos} visita={visita} /> : undefined}
          primaryAction={puedeAnotar ? <SubirRecords liceos={liceos} visita={visita} /> : undefined}
        />

        {/* Son notas de menores: solo puede leerlas el proveedor contratado (Claude). */}
        {leeConIA && proveedorActivo() !== "anthropic" && (
          <p className="text-body flex items-start gap-2 rounded-card bg-marca-50 p-4 text-marca-700">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t(hayClaveIA() ? "soloPruebas" : "sinIA")}
          </p>
        )}

        {filas.length > 0 && (
          <Suspense>
            <FilterBar
              placeholder={t("buscar")}
              totalChips={base.length}
              chips={ESTADOS.map((e) => ({ value: e, label: te(e), count: base.filter((f) => enEstado(f.estado, e)).length }))}
              selectores={[
                { param: "liceo", label: t("clase.liceo"), todos: t("todosLiceos"), opciones: opciones(filas.map((f) => [f.liceo_id, f.liceo])) },
                ...(quien.esDirector ? [{ param: "profesor", label: t("profesor"), todos: t("todosProfesores"), opciones: opciones(filas.map((f) => [f.profesor_id, f.profesor])) }] : []),
              ]}
            />
          </Suspense>
        )}

        {lista.length > 0 ? (
          <ListaPrecalificacion filas={lista} minimo={Number(ajustes["becas.promedio_liceo_minimo"]) || 89} soloLectura={soloLectura} pendientes={leeConIA ? filas.filter((f) => f.estado === "por_leer").map((f) => f.id) : []} />
        ) : filas.length > 0 ? (
          <EmptyState icon={FileScan} title={t("vacioFiltro")} readOnly />
        ) : puedeAnotar || soloLectura ? (
          <EmptyState icon={FileScan} title={t("vacio")} description={soloLectura ? undefined : t("vacioAyuda")} readOnly />
        ) : (
          <EmptyState icon={School} title={t("sinLiceos")} description={t("sinLiceosAyuda")} readOnly />
        )}
      </TextosDePantalla>
    </PageContainer>
  );
}
