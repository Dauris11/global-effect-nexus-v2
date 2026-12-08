import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { RevisionDocente } from "@/components/examenes/revision-docente";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirDocencia } from "@/lib/auth";
import { docenteDe } from "@/server/examenes/motor";
import { intentoParaDocente } from "@/server/examenes/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "examenes" });
  return { title: t("review.title") };
}

/** Un intento entregado: lo que contestó, la clave y la nota a mano de lo que no se califica solo. */
export default async function PaginaIntentoDocente({ params }: { params: Promise<{ locale: string; intentoId: string }> }) {
  const { locale, intentoId } = await params;
  const usuario = await requerirDocencia();
  const docenteId = docenteDe(usuario);
  if (docenteId === false || !/^[0-9a-f-]{36}$/i.test(intentoId)) notFound();

  const [t, mensajes, intento] = await Promise.all([
    getTranslations({ locale, namespace: "examenes" }),
    mensajesCliente(["examenes"]),
    intentoParaDocente(docenteId, intentoId),
  ]);
  if (!intento || intento.estado === "en_curso") notFound();

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        breadcrumb={[
          { etiqueta: intento.titulo, href: `/portal/profesor/clases/${intento.claseClave}/examen/${intento.asignacionId}` },
          { etiqueta: intento.estudiante },
        ]}
        title={intento.estudiante}
        secondaryActions={
          <span className="text-label tabular-nums">
            {t("results.attempt", { n: intento.numero })} · {t("results.score", { n: intento.puntos ?? 0, max: intento.posibles ?? 0 })}
          </span>
        }
      />
      <NextIntlClientProvider messages={mensajes}>
        <RevisionDocente intento={intento} />
      </NextIntlClientProvider>
    </div>
  );
}
