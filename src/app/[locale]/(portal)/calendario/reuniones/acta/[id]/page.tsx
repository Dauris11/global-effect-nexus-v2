import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { ActaReunion } from "@/components/reuniones/acta-reunion";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { claveDia, fechaLarga } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { invitadosDeReunion } from "@/server/reuniones/invitados";
import { asistenciaDeReunion, grabacionesDeReunion, reunionDeSala, transcripcionDeReunion } from "@/server/reuniones/sala";
import { tareasDeLaMinuta } from "@/server/reuniones/tareas-minuta";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;

  return { title: (await getTranslations({ locale, namespace: "actaReunion" }))("titulo") };
}

/**
 * El acta de una reunión: asistencia, minuta y grabaciones. La ven los convocados, igual que la reunión; la lista, lo
 * que se transcribió y el borrador de Elly son solo de quien la dirige. No se exige `reuniones.leer` porque un
 * estudiante convocado puede no tenerlo.
 */
export default async function PaginaActa({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const [usuario, { locale, id }] = await Promise.all([requerirUsuario(), params]);
  const reunion = await reunionDeSala(id, usuario);

  if (!reunion) notFound();
  const { dirige } = reunion;
  const [t, mensajes, filas, frases, grabaciones, invitados, { tareas, personas }] = await Promise.all([
    getTranslations({ locale, namespace: "actaReunion" }),
    mensajesCliente(["actaReunion", "salaNativa", "export"]),
    dirige ? asistenciaDeReunion(id) : [],
    dirige ? transcripcionDeReunion(id) : [],
    grabacionesDeReunion(id),
    dirige ? invitadosDeReunion(id) : [],
    dirige ? tareasDeLaMinuta(id, usuario.id) : { tareas: [], personas: [] },
  ]);

  return (
    <PageContainer className="space-y-6">
      <NextIntlClientProvider messages={mensajes}>
        <PageHeader
          title={reunion.titulo}
          subtitle={`${fechaLarga(reunion.fecha, locale === "en" ? "en" : "es")} · ${reunion.hora_inicio}–${reunion.hora_fin} · ${reunion.organizador_nombre}`}
          secondaryActions={
            <>
              <StatusBadge status={reunion.estado} />
              {dirige && <MenuExportar documentos={[{ tipo: "acta-reunion", etiqueta: t("documento"), params: { id } }, ...(frases.length > 0 ? [{ tipo: "transcripcion-reunion" as const, etiqueta: t("documentoTranscripcion"), params: { id } }] : [])]} />}
            </>
          }
        />
        <ActaReunion
          reunionId={id}
          dirige={dirige}
          puedeElly={reunion.notas}
          puedeBorrar={reunion.graba}
          agenda={reunion.agenda}
          minuta={reunion.conclusiones_o_minuta}
          borrador={dirige ? reunion.minuta_borrador : null}
          filas={filas}
          invitados={invitados}
          frases={frases}
          grabaciones={grabaciones}
          tareas={tareas}
          personas={personas}
          creaTareas={usuarioTienePermiso(usuario, "operaciones.escribir")}
          hoy={claveDia()}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
