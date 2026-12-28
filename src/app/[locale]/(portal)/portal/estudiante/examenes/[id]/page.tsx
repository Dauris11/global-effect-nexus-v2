import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { PortadaExamen } from "@/components/examenes/portada-examen";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirRol } from "@/lib/auth";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { examenParaEstudiante } from "@/server/examenes/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "examenes" });
  return { title: t("take.title") };
}

/** Portada de un examen. Solo de una clase donde el estudiante está inscrito; si no, 404. */
export default async function PaginaExamenEstudiante({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const usuario = await requerirRol(["estudiante"]);
  const estudiante = await estudianteDeUsuario(usuario.id);
  if (!estudiante.id || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [tc, mensajes, examen] = await Promise.all([
    getTranslations({ locale, namespace: "studentClasses" }),
    mensajesExtra(["examenes"]),
    examenParaEstudiante(estudiante.id, id),
  ]);
  if (!examen) notFound();

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader
        breadcrumb={[{ etiqueta: tc("tasks.title"), href: "/portal/estudiante/tareas" }, { etiqueta: examen.materia }]}
        title={examen.titulo}
      />
      <TextosDePantalla messages={mensajes}>
        <PortadaExamen examen={examen} idioma={locale} />
      </TextosDePantalla>
    </div>
  );
}
