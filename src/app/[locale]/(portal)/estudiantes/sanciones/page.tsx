import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { FilterBar } from "@/components/app/filter-bar";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { ListaSanciones } from "@/components/sanciones/lista-sanciones";
import { NuevaSancion } from "@/components/sanciones/nueva-sancion";
import { FileWarning } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { estadoSancion, MOTIVOS_SANCION } from "@/lib/sanciones";
import { becadosParaSancionar, todasLasSanciones } from "@/server/sanciones/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "sanciones" });

  return { title: t("titulo") };
}

/** Todas las sanciones de los becados: quién la tiene, por qué y si ya la leyó. */
export default async function PaginaSanciones({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ motivo?: string; estado?: string; q?: string }> }) {
  const [{ locale }, { motivo, estado, q }] = await Promise.all([params, searchParams]);
  const usuario = await requerirPermiso("expedientes.leer");
  const puedeEscribir = usuarioTienePermiso(usuario, "expedientes.escribir");
  const [t, todas, becados, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "sanciones" }),
    todasLasSanciones(),
    puedeEscribir ? becadosParaSancionar() : Promise.resolve([]),
    mensajesCliente(["sanciones"]),
  ]);
  const texto = (q ?? "").trim().toLowerCase();
  const visibles = todas.filter(
    (s) => (!motivo || s.motivo === motivo) && (!estado || estadoSancion(s) === estado) && (!texto || s.estudiante.toLowerCase().includes(texto)),
  );
  const nueva = puedeEscribir ? <NuevaSancion becados={becados} /> : undefined;

  return (
    <NextIntlClientProvider messages={mensajes}>
      <PageContainer className="space-y-6">
        <PageHeader title={t("titulo")} primaryAction={todas.length > 0 ? nueva : undefined} />
        {todas.length === 0 ? (
          <EmptyState icon={FileWarning} title={t("vacio")} description={t("vacioAyuda")} action={nueva} readOnly />
        ) : (
          <>
            <Suspense fallback={null}>
              <FilterBar
                chips={[
                  { value: "sin_leer", label: t("estado.sin_leer"), count: todas.filter((s) => estadoSancion(s) === "sin_leer").length },
                  ...MOTIVOS_SANCION.map((m) => ({ value: m, param: "motivo", label: t(`motivo.${m}`), count: todas.filter((s) => s.motivo === m).length })),
                ]}
                totalChips={todas.length}
                placeholder={t("buscarEstudiante")}
              />
            </Suspense>
            {visibles.length === 0 ? <EmptyState icon={FileWarning} title={t("sinResultados")} readOnly /> : <ListaSanciones sanciones={visibles} modo={puedeEscribir ? "administrar" : "lectura"} conNombre />}
          </>
        )}
      </PageContainer>
    </NextIntlClientProvider>
  );
}
