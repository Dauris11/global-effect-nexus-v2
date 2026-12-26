import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { RevisionEstudianteVista } from "@/components/examenes/revision-estudiante";
import { TomarExamen } from "@/components/examenes/tomar-examen";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirRol } from "@/lib/auth";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { examenParaEstudiante, intentoParaEstudiante, revisionParaEstudiante } from "@/server/examenes/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "examenes" });
  return { title: t("take.title") };
}

/**
 * Un intento: abierto se contesta; entregado (o vencido) muestra el resultado. Es la misma URL para que, al
 * acabarse el tiempo, recargar lleve solo al resultado. El intento es del estudiante de la sesión o 404.
 */
export default async function PaginaIntentoEstudiante({ params }: { params: Promise<{ locale: string; intentoId: string }> }) {
  const { locale, intentoId } = await params;
  const usuario = await requerirRol(["estudiante"]);
  const estudiante = await estudianteDeUsuario(usuario.id);
  if (!estudiante.id || !/^[0-9a-f-]{36}$/i.test(intentoId)) notFound();

  const [t, mensajes, intento] = await Promise.all([
    getTranslations({ locale, namespace: "examenes" }),
    mensajesCliente(["examenes"]),
    intentoParaEstudiante(estudiante.id, intentoId),
  ]);
  if (!intento) notFound();

  if ("cerrado" in intento) {
    const revision = await revisionParaEstudiante(estudiante.id, intentoId);
    if (!revision) notFound();
    const examen = await examenParaEstudiante(estudiante.id, revision.asignacionId);
    return (
      <div className="animate-entrada space-y-6">
        <PageHeader
          breadcrumb={[{ etiqueta: revision.titulo, href: `/portal/estudiante/examenes/${revision.asignacionId}` }, { etiqueta: t("results.attempt", { n: revision.numero }) }]}
          title={revision.titulo}
        />
        <NextIntlClientProvider messages={mensajes}>
          <RevisionEstudianteVista revision={revision} puedeOtro={examen?.puedeEmpezar ?? false} />
        </NextIntlClientProvider>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-section">{intento.titulo}</h1>
      <NextIntlClientProvider messages={mensajes}>
        <TomarExamen intento={intento} />
      </NextIntlClientProvider>
    </div>
  );
}
