import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { ListaReunion } from "@/components/bienestar/lista-reunion";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { MES_SERVICIO } from "@/lib/servicio-mensual";
import { codigoActual, presentesDelMes } from "@/server/bienestar/asistencia";
import { planillaDelMes } from "@/server/bienestar/consultas";
import { mesEnCurso } from "@/server/bienestar/evidencias";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "servicioMensual.lista" });

  return { title: t("titulo") };
}

/** Pasar lista en la reunión del mes, con QR o desde la tableta. Es presencial: no tiene que ver con las videollamadas. */
export default async function PaginaAsistenciaReunion({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ mes?: string }> }) {
  const [{ locale }, { mes: pedido }] = await Promise.all([params, searchParams]);

  await requerirPermiso("operaciones.escribir");
  const mes = MES_SERVICIO.test(pedido ?? "") ? pedido! : await mesEnCurso();
  const [t, tm, filas, codigo, presentes, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "servicioMensual.lista" }),
    getTranslations({ locale, namespace: "monthlyServices" }),
    planillaDelMes(mes),
    codigoActual(mes),
    presentesDelMes(mes),
    mensajesCliente(["servicioMensual"]),
  ]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader title={`${t("titulo")} · ${mes}`} breadcrumb={[{ etiqueta: tm("title"), href: `/operaciones/servicios-mensuales?mes=${mes}` }, { etiqueta: t("titulo") }]} />
      <NextIntlClientProvider messages={mensajes}>
        <ListaReunion
          mes={mes}
          convocados={filas.map((f) => ({ id: f.estudiante_id, nombre: f.nombre, grupo: f.grupo, excusado: f.reunion_excusada }))}
          inicial={{ codigo, presentes }}
        />
      </NextIntlClientProvider>
    </PageContainer>
  );
}
