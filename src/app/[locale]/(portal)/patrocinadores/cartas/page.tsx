import type { Metadata } from "next";
import { Inbox, Mail, Send } from "@/components/ui/icon";
import { getTranslations } from "next-intl/server";

import { CartasEnviadas } from "@/components/correos/cartas-enviadas";
import { ConfiguracionCorreos } from "@/components/correos/configuracion-correos";
import { EstadoApiCorreos } from "@/components/correos/estado-api-correos";
import { ListaCartas } from "@/components/correos/lista-cartas";
import { ResumenPorPatrocinador } from "@/components/correos/resumen-por-patrocinador";
import { PageContainer } from "@/components/app/page-container";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { variantesBoton } from "@/components/ui/button-variantes";
import { mensajesExtra } from "@/i18n/mensajes-cliente";
import { TextosDePantalla } from "@/i18n/textos-de-pantalla";
import { Link } from "@/i18n/navigation";
import { requerirPermiso } from "@/lib/auth";
import { usuarioTienePermiso } from "@/lib/rbac";
import { ultimosDoceMeses } from "@/server/bienestar/consultas";
import {
  cartasEnviadasRecientes,
  cartasPorPatrocinador,
  cartasPorRevisar,
  estadoApiCorreos,
  estudiantesActivosParaVincular,
} from "@/server/correos/consultas";
import { parametros } from "@/server/parametros/consultas";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "sponsorMail" });

  return { title: t("title") };
}

/**
 * Cartas de los becados a sus patrocinadores: configuración del buzón y modo
 * manual/automático, cartas esperando decisión y estado de entrega del mes.
 */
export default async function PaginaCorreos({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const usuario = await requerirPermiso("cartas.leer");
  const esAdmin = usuarioTienePermiso(usuario, "configuracion.editar");
  const puede = {
    editar: usuarioTienePermiso(usuario, "cartas.editar"),
    revisar: usuarioTienePermiso(usuario, "cartas.revisar"),
    aprobar: usuarioTienePermiso(usuario, "cartas.aprobar"),
  };

  const meses = await ultimosDoceMeses();
  const mes = meses[0] ?? "";

  const [t, mensajes, ajustes, apiCorreos, cartas, enviadas, estudiantes, porPatrocinador] = await Promise.all([
    getTranslations({ locale, namespace: "sponsorMail" }),
    mensajesExtra(["sponsorMail"]),
    parametros(),
    estadoApiCorreos(),
    cartasPorRevisar(),
    cartasEnviadasRecientes(mes),
    // La lista de becados solo hace falta para decir de quién es una carta.
    puede.editar ? estudiantesActivosParaVincular() : [],
    cartasPorPatrocinador(mes),
  ]);

  const buzonConfigurado = ajustes["correos.buzon_recepcion"];

  return (
    <PageContainer className="space-y-8 pb-10">
      <PageHeader
        title={t("title")}
        secondaryActions={usuarioTienePermiso(usuario, "patrocinadores.leer") && (
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/patrocinadores" className={variantesBoton({ variant: "outline", size: "sm" })}>
              {t("links.directory")}
            </Link>
            <Link href="/estudiantes/becas" className={variantesBoton({ variant: "outline", size: "sm" })}>
              {t("links.grants")}
            </Link>
          </div>
        )}
      />

      <TextosDePantalla messages={mensajes}>
        <ConfiguracionCorreos
          esAdmin={esAdmin}
          buzonRecepcion={buzonConfigurado}
        />
        {puede.aprobar && <EstadoApiCorreos datos={apiCorreos} />}
      </TextosDePantalla>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("pending", { n: cartas.length })}</p>
        {cartas.length === 0 ? (
          <EmptyState icon={Inbox} title={t("emptyTitle")} readOnly />
        ) : (
          <ListaCartas
            cartas={cartas}
            estudiantes={estudiantes}
            puede={puede}
            buzonConfigurado={buzonConfigurado}
            correoFundacion={ajustes["contacto.correo"]}
          />
        )}
      </section>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("delivery.sectionTitle", { n: enviadas.length })}</p>
        {enviadas.length === 0 ? (
          <EmptyState icon={Send} title={t("delivery.empty")} readOnly />
        ) : (
          <CartasEnviadas cartas={enviadas} buzonConfigurado={buzonConfigurado} />
        )}
      </section>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("bySponsor", { mes })}</p>
        {porPatrocinador.length === 0 ? (
          <EmptyState icon={Mail} title={t("noSponsors")} readOnly />
        ) : (
          <ResumenPorPatrocinador filas={porPatrocinador} />
        )}
      </section>
    </PageContainer>
  );
}
