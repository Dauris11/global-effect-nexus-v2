import type { Metadata } from "next";
import { Suspense } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { SelectorMes } from "@/components/app/selector-mes";
import { ConfigurarReunion } from "@/components/bienestar/configurar-reunion";
import { NuevaExcusa } from "@/components/bienestar/excusas";
import { ListaReunion } from "@/components/bienestar/lista-reunion";
import { MenuExportar } from "@/components/compartido/menu-exportar";
import { CalendarDays } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { diaEnRD, fechaCorta } from "@/lib/fechas";
import { horaCorta } from "@/lib/parametros";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MES_SERVICIO } from "@/lib/servicio-mensual";
import { fechasDelMes } from "@/server/bienestar/evidencias";
import { listaDeReunion, masDias, mesesDeReunion, reunionEnFoco, reunionesEntre, situacionDeReunion } from "@/server/bienestar/reunion-mensual";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "servicioMensual.reunionMensual" });

  return { title: t("titulo") };
}

/**
 * Reunión mensual: recibir a los estudiantes escaneando su pase o marcándolos en la lista. La abre todo el equipo; de
 * las excusas solo se ve que existen, y configurar o registrar una pide además `operaciones.escribir`.
 */
export default async function PaginaReunionMensual({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ mes?: string }> }) {
  const [{ locale }, { mes: pedido }] = await Promise.all([params, searchParams]);
  const idioma = locale === "en" ? "en" : "es";
  const usuario = await requerirPermiso("reuniones.pasar_lista");
  const configura = usuarioTienePermiso(usuario, "operaciones.escribir");
  const hoy = diaEnRD();

  const [t, te, foco, cercanas, meses, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "servicioMensual.reunionMensual" }),
    getTranslations({ locale, namespace: "export" }),
    reunionEnFoco(hoy),
    reunionesEntre(masDias(hoy, -190), masDias(hoy, 70)),
    mesesDeReunion(),
    mensajesCliente(["servicioMensual"]),
  ]);
  const mes = MES_SERVICIO.test(pedido ?? "") ? pedido! : (foco?.mes ?? hoy.slice(0, 7));
  const [fechas, situacion, lista] = await Promise.all([fechasDelMes(mes), situacionDeReunion(mes), listaDeReunion(mes)]);
  const fecha = fechas?.reunion_fecha ?? null;
  const modo = situacion === "celebrada" ? "pasada" : fecha === hoy ? "hoy" : "futura";
  const cuando = [fecha && fechaCorta(fecha, idioma), fechas?.reunion_hora && horaCorta(fechas.reunion_hora, idioma), fechas?.reunion_lugar].filter(Boolean).join(" · ");

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={t("titulo")}
        subtitle={situacion === "sin_reunion" ? undefined : cuando || undefined}
        secondaryActions={
          <>
            <Suspense fallback={null}>
              <SelectorMes meses={[...new Set([...cercanas.map((r) => r.mes), mes])].sort().reverse()} valor={mes} etiqueta={t("mes")} />
            </Suspense>
            {situacion !== "sin_reunion" && <MenuExportar documentos={[{ tipo: "lista-reunion", etiqueta: te("docs.meetingAttendance"), params: { mes } }]} />}
            {configura && (
              <NextIntlClientProvider messages={mensajes}>
                <NuevaExcusa equipo={{ mes, estudiantes: lista.map((c) => ({ id: c.id, nombre: c.nombre })) }} />
                <ConfigurarReunion key={mes} mes={mes} meses={meses} />
              </NextIntlClientProvider>
            )}
          </>
        }
      />

      {situacion === "sin_reunion" ? (
        <EmptyState icon={CalendarDays} title={t("noHay")} description={configura ? t("noHayConfigura") : t("noHayPide")} readOnly />
      ) : (
        <NextIntlClientProvider messages={mensajes}>
          <ListaReunion key={mes} mes={mes} inicial={lista} modo={modo} />
        </NextIntlClientProvider>
      )}
    </PageContainer>
  );
}
