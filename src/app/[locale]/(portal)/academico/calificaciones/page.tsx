import type { Metadata } from "next";
import { ChevronRight, FileUp } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { FormularioCarga } from "@/components/universidades/carga-calificaciones/formulario-carga";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Link } from "@/i18n/navigation";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { cargasRecientes, universidadesParaCarga } from "@/server/universidades/carga-consultas";

import { Paginado } from "@/components/app/paginado";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "catalog.upload" });

  return { title: t("title") };
}

/** Subir las calificaciones de una universidad: asistente guiado, con lectura por IA y revisión humana. */
export default async function PaginaSubirCalificaciones({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ universidad?: string }>;
}) {
  const { locale } = await params;
  const { universidad: pedida = "" } = await searchParams;

  await requerirPermiso("expedientes.escribir");

  const [t, universidades, recientes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "catalog.upload" }),
    universidadesParaCarga(),
    cargasRecientes(),
    mensajesCliente(["catalog", "common"]),
  ]);
  // Desde Estudiantes llega el valor del filtro (siglas, o el id): si no cuadra con
  // ninguna universidad activa, el selector queda vacío y se elige a mano.
  const clave = pedida.trim().toLowerCase();
  const universidadInicial = clave
    ? universidades.find((u) => u.id === pedida || u.siglas.toLowerCase() === clave)
    : undefined;

  return (
    <div className="animate-entrada space-y-6">
      {/* El alta vive en un panel lateral: la acción principal de la página lo abre. */}
      <PageHeader
        title={t("title")}
        primaryAction={
          <NextIntlClientProvider messages={mensajes}>
            <FormularioCarga
              universidades={universidades}
              anioInicial={new Date().getFullYear()}
              universidadInicial={universidadInicial?.id ?? ""}
            />
          </NextIntlClientProvider>
        }
      />

      {recientes.length === 0 ? (
        <EmptyState icon={FileUp} title={t("review.empty")} description={t("review.emptyHint")} readOnly />
      ) : (
        <section className="space-y-2">
          <h2 className="texto-titulo-seccion">{t("review.recent")}</h2>
          <ul className="divide-y divide-linea rounded-card border border-linea bg-card">
            <Paginado como="item">{recientes.map((c) => (
              <li key={c.id}>
                <Link href={`/academico/calificaciones/${c.id}`} className="flex min-h-11 items-center gap-3 p-3 hover:bg-muted">
                  <span className="min-w-0 flex-1 font-medium">{c.siglas} · {c.anio}-{c.ronda}</span>
                  <Badge variant={c.estado === "confirmada" ? "marca" : "neutra"}>{t(`review.state.${c.estado as "borrador"}`)}</Badge>
                  <ChevronRight className="size-4 shrink-0 text-tinta-3" />
                </Link>
              </li>
            ))}</Paginado>
          </ul>
        </section>
      )}
    </div>
  );
}
