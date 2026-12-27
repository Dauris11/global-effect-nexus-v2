import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { AvanceGrupos } from "@/components/expedientes/papel/avance-grupos";
import { ColaPapel } from "@/components/expedientes/papel/cola-papel";
import { SubirPapel } from "@/components/expedientes/papel/subir-papel";
import { Button } from "@/components/ui/button";
import { FileScan, Info } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { hayClaveIA, proveedorActivo } from "@/lib/modelo-ia";
import { avancePorGrupo, borradoresAbiertos } from "@/server/expedientes/borradores";
import { parametros } from "@/server/parametros/consultas";

// Subir una tanda descarga y guarda cada archivo; la lectura con IA va aparte, en su ruta.
export const maxDuration = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "expedientesPapel" });

  return { title: t("titulo") };
}

/** Pasar al portal los expedientes en papel (0244): subir varios seguidos, revisar lo leído y ver cuánto falta por grupo. */
export default async function PaginaExpedientesEnPapel({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ grupo?: string }> }) {
  const [{ locale }, { grupo }] = await Promise.all([params, searchParams]);

  await requerirPermiso("expedientes.escribir");
  const elegido = /^\d{1,3}$/.test(grupo ?? "") ? Number(grupo) : undefined;
  const [t, filas, avance, ajustes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "expedientesPapel" }),
    borradoresAbiertos({ grupo: elegido }),
    avancePorGrupo(),
    parametros(),
    mensajesCliente(["expedientesPapel"]),
  ]);
  const enCola = avance.filter((g) => g.grupo && g.porRevisar + g.porLeer > 0);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <div className="animate-entrada space-y-6">
        <PageHeader title={t("titulo")} primaryAction={<SubirPapel grupoActual={Number(ajustes["becas.grupo_actual"]) || 10} />} />

        {/* Una ficha real lleva cédula, salud e historia familiar: solo puede leerla el proveedor contratado (Claude). */}
        {proveedorActivo() !== "anthropic" && (
          <p className="text-body flex items-start gap-2 rounded-card bg-marca-50 p-4 text-marca-700">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t(hayClaveIA() ? "soloPruebas" : "sinIA")}
          </p>
        )}

        <section aria-labelledby="papel-cola" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="papel-cola" className="text-section font-semibold text-tinta">{t("cola.titulo")}</h2>
            {(enCola.length > 1 || elegido) && (
              <nav aria-label={t("subir.grupo")} className="flex flex-wrap gap-2">
                {[null, ...enCola.map((g) => g.grupo)].map((g) => (
                  <Button key={g ?? "todos"} asChild size="sm" variant={g === (elegido ?? null) ? "default" : "outline"}>
                    <Link href={`/estudiantes/expedientes/papel${g ? `?grupo=${g}` : ""}`} aria-current={g === (elegido ?? null) ? "page" : undefined}>
                      {g ? t("cola.grupo", { n: g }) : t("cola.todos")}
                    </Link>
                  </Button>
                ))}
              </nav>
            )}
          </div>
          {/* El botón de subir es solo el del encabezado: en el vacío, la ventana desaparecería al entrar el primero. */}
          {filas.length > 0 ? <ColaPapel filas={filas} /> : <EmptyState icon={FileScan} title={t("cola.vacia")} description={t("cola.vaciaAyuda")} readOnly />}
        </section>

        <section aria-labelledby="papel-avance" className="space-y-3">
          <h2 id="papel-avance" className="text-section font-semibold text-tinta">{t("avance.titulo")}</h2>
          <AvanceGrupos grupos={avance} puedeEscribir />
        </section>
      </div>
    </NextIntlClientProvider>
  );
}
