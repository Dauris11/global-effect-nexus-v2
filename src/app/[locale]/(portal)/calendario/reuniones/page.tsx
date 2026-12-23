import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { HubReuniones } from "@/components/reuniones/hub-reuniones";
import { PageHeader } from "@/components/app/page-header";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_SALA_NATIVA, MAXIMO_SIN_SERVIDOR } from "@/lib/reuniones";
import { sfuConfigurado } from "@/server/reuniones/sfu";
import {
  listarCandidatosParticipantes,
  listarReuniones,
  metricasReuniones,
} from "@/server/reuniones/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reuniones" });
  return { title: t("title") };
}

/**
 * Agenda Institucional de Reuniones y Tutorías.
 *
 * Sustituye completamente el antiguo módulo clínico de psicología:
 * Centraliza las reuniones de coordinación interna, sesiones de tutoría
 * académica, seguimiento con estudiantes y acuerdos de dirección.
 */
export default async function PaginaReuniones({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ agendar?: string }>;
}) {
  const { locale } = await params;
  const { agendar } = await searchParams;

  const usuario = await requerirPermiso("reuniones.leer");
  const puedeGestionar = usuarioTienePermiso(usuario, "reuniones.gestionar");
  const verTodas = usuarioTienePermiso(usuario, "reuniones.ver_todas");
  const puedeAgendar = usuarioTienePermiso(usuario, "reuniones.agendar");

  const [t, reuniones, candidatos, metricas, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "reuniones" }),
    listarReuniones({ usuarioId: usuario.id, verTodas }),
    listarCandidatosParticipantes({ usuarioId: usuario.id, rol: usuario.rol }),
    metricasReuniones({ usuarioId: usuario.id, verTodas }),
    mensajesCliente(["reuniones"]),
  ]);

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader title={t("title")} />

      <NextIntlClientProvider messages={mensajes}>
        <HubReuniones
          reunionesIniciales={reuniones}
          candidatos={candidatos}
          metricas={metricas}
          usuarioActualId={usuario.id}
          puedeGestionar={puedeGestionar}
          puedeAgendar={puedeAgendar}
          maximoSala={sfuConfigurado() ? MAXIMO_SALA_NATIVA : MAXIMO_SIN_SERVIDOR}
          abrirAgendarAlCargar={agendar === "true" || agendar === "1"}
        />
      </NextIntlClientProvider>
    </div>
  );
}
