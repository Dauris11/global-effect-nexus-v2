import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { ListaSanciones } from "@/components/sanciones/lista-sanciones";
import { ShieldCheck } from "@/components/ui/icon";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { requerirBeneficiosBeca } from "@/lib/auth";
import { estudianteDeUsuario } from "@/server/estudiantes/portal";
import { sancionesDelEstudiante } from "@/server/sanciones/consultas";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "sanciones" });

  return { title: t("tituloEstudiante") };
}

/** Las sanciones del propio estudiante: a donde lleva el aviso, con el botón para confirmar que la leyó. */
export default async function PaginaMisSanciones({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await requerirBeneficiosBeca();
  const estudiante = await estudianteDeUsuario(usuario.id);
  const [t, sanciones, mensajes] = await Promise.all([getTranslations({ locale, namespace: "sanciones" }), sancionesDelEstudiante(estudiante.id), mensajesExtra(["sanciones"])]);

  return (
    <div className="animate-entrada space-y-6">
      <PageHeader title={t("tituloEstudiante")} />
      {sanciones.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={t("vacioEstudiante")} readOnly />
      ) : (
        <TextosDePantalla messages={mensajes}>
          <ListaSanciones sanciones={sanciones} modo="estudiante" />
          <p className="text-meta">{t("ayudaEstudiante")}</p>
        </TextosDePantalla>
      )}
    </div>
  );
}
