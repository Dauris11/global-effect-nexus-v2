import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { RevisarPapel } from "@/components/expedientes/papel/revisar-papel";
import { textosCatalogo, textosEdicion } from "@/components/expedientes/textos-edicion";
import { Button } from "@/components/ui/button";
import { FileQuestion, Loader2 } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { registrar } from "@/lib/auditoria";
import { borradoresAbiertos, borradorPorId, buscarCoincidencias, originalesDeBorrador } from "@/server/expedientes/borradores";
import { arbolCatalogo } from "@/server/universidades/consultas";

// El dictado extrae los datos con la IA dentro de una acción de esta página.
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "expedientesPapel" });

  return { title: t("revisar.titulo") };
}

export default async function PaginaRevisarPapel({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const usuario = await requerirPermiso("expedientes.escribir");
  const [t, borrador] = await Promise.all([getTranslations({ locale, namespace: "expedientesPapel" }), UUID.test(id) ? borradorPorId(id) : null]);
  const migas = [{ etiqueta: t("titulo"), href: "/estudiantes/expedientes/papel" }, { etiqueta: t("revisar.titulo") }];

  if (!borrador || borrador.estado !== "por_revisar") {
    const enLectura = borrador?.estado === "leyendo" || borrador?.estado === "por_leer";

    return (
      <div className="animate-entrada space-y-6">
        <PageHeader title={t("revisar.titulo")} breadcrumb={migas} />
        <EmptyState
          icon={enLectura ? Loader2 : FileQuestion}
          title={t(enLectura ? "revisar.leyendo" : "revisar.cerrado")}
          action={
            <Button asChild variant="outline">
              <Link href={borrador?.estudiante_id ? `/estudiantes/expedientes/${borrador.estudiante_id}` : "/estudiantes/expedientes/papel"}>
                {t(borrador?.estudiante_id ? "revisar.verExpediente" : "revisar.volver")}
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const [tr, tc, originales, coincidencias, arbol, cola, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "records" }),
    getTranslations({ locale, namespace: "catalog" }),
    originalesDeBorrador(id),
    buscarCoincidencias(borrador.valores, id),
    arbolCatalogo(),
    borradoresAbiertos(),
    mensajesCliente(["expedientesPapel", "entrevistaElly"]),
    // Igual que al abrir una ficha: trae la historia de vida y la salud de una persona, y queda quién la vio.
    registrar({ usuarioId: usuario.id, accion: "expediente_papel.consultado", entidad: "expediente_borrador", entidadId: id, datos: {} }),
  ]);
  const siguiente = cola.find((f) => f.id !== id && f.estado === "por_revisar" && (!borrador.grupo || f.grupo === borrador.grupo)) ?? cola.find((f) => f.id !== id && f.estado === "por_revisar");

  return (
    <NextIntlClientProvider messages={mensajes}>
      <div className="animate-entrada space-y-6">
        <PageHeader title={borrador.valores.nombre ?? t("revisar.titulo")} breadcrumb={migas} />
        <RevisarPapel
          key={`${id}-${borrador.version}`}
          borrador={borrador}
          originales={originales}
          coincidencias={coincidencias}
          siguiente={siguiente?.id ?? null}
          pendientes={cola.filter((f) => f.estado === "por_leer").map((f) => f.id)}
          textos={textosEdicion(tr)}
          catalogo={{ arbol, textos: textosCatalogo((k, v) => tc(k as never, v as never)) }}
          idioma={locale === "en" ? "en" : "es"}
        />
      </div>
    </NextIntlClientProvider>
  );
}
