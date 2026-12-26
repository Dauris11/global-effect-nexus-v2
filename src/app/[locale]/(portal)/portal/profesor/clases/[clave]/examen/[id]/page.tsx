import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { ConstructorExamen } from "@/components/examenes/constructor-examen";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirDocencia } from "@/lib/auth";
import { esTipoPregunta } from "@/lib/examenes";
import { docenteDe } from "@/server/examenes/motor";
import { examenParaDocente, intentosDelExamen, plantillasDelUsuario } from "@/server/examenes/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "examenes" });
  return { title: t("builder.title") };
}

/**
 * Constructor del examen. La puerta es doble: `requerirDocencia` y el examen tiene que ser de una clase de
 * este docente (`EXAMEN_DEL_DOCENTE` dentro de la consulta); si no, el mismo 404 que uno inexistente.
 */
export default async function PaginaExamenDocente({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; clave: string; id: string }>;
  /** `?pregunta=<tipo>`: recién creado, abre la primera pregunta de ese tipo. */
  searchParams: Promise<{ pregunta?: string }>;
}) {
  const [{ locale, id }, { pregunta }] = await Promise.all([params, searchParams]);
  const usuario = await requerirDocencia();
  const docenteId = docenteDe(usuario);
  if (docenteId === false || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [t, tc, mensajes, examen, intentos, plantillas] = await Promise.all([
    getTranslations({ locale, namespace: "examenes" }),
    getTranslations({ locale, namespace: "teacherClasses" }),
    mensajesCliente(["examenes"]),
    examenParaDocente(docenteId, id),
    intentosDelExamen(docenteId, id),
    plantillasDelUsuario(usuario.id),
  ]);
  if (!examen) notFound();

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        breadcrumb={[
          { etiqueta: tc("title"), href: "/portal/profesor/clases" },
          { etiqueta: examen.materia, href: `/portal/profesor/clases/${examen.claseClave}?tab=tareas` },
          { etiqueta: examen.titulo },
        ]}
        title={examen.titulo}
        secondaryActions={<span className="text-label text-tinta-2">{examen.listo ? t("builder.published") : t("builder.draftBadge")}</span>}
      />
      <NextIntlClientProvider messages={mensajes}>
        <ConstructorExamen examen={examen} intentos={intentos} plantillas={plantillas} primeraPregunta={esTipoPregunta(pregunta) ? pregunta : undefined} />
      </NextIntlClientProvider>
    </div>
  );
}
