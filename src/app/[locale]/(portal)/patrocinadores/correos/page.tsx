import type { Metadata } from "next";
import { Inbox, Mail, Send } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { CartasEnviadas } from "@/components/correos/cartas-enviadas";
import { ConfiguracionCorreos } from "@/components/correos/configuracion-correos";
import { ListaCartas } from "@/components/correos/lista-cartas";
import { ResumenPorPatrocinador } from "@/components/correos/resumen-por-patrocinador";
import { EncabezadoPagina } from "@/components/ui/encabezado-pagina";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirPermiso } from "@/lib/auth";
import { esRolTotal } from "@/lib/rbac";
import { ultimosDoceMeses } from "@/server/bienestar/consultas";
import {
  cartasEnviadasRecientes,
  cartasPorPatrocinador,
  cartasPorRevisar,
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

  const usuario = await requerirPermiso("patrocinadores.escribir");
  const esAdmin = usuario.rol === "admin" || esRolTotal(usuario.rol);

  const meses = await ultimosDoceMeses();
  const mes = meses[0] ?? "";

  const [t, mensajes, ajustes, cartas, enviadas, estudiantes, porPatrocinador] = await Promise.all([
    getTranslations({ locale, namespace: "sponsorMail" }),
    mensajesCliente(["sponsorMail"]),
    parametros(),
    cartasPorRevisar(),
    cartasEnviadasRecientes(mes),
    estudiantesActivosParaVincular(),
    cartasPorPatrocinador(mes),
  ]);

  const buzonConfigurado = ajustes["correos.buzon_recepcion"];
  const reenvioAutomatico = ajustes["correos.reenvio_automatico"] === "1";

  return (
    <div className="animate-entrada space-y-8 pb-10">
      <EncabezadoPagina titulo={t("title")} />

      <NextIntlClientProvider messages={mensajes}>
        <ConfiguracionCorreos
          esAdmin={esAdmin}
          buzonRecepcion={buzonConfigurado}
          reenvioAutomatico={reenvioAutomatico}
        />
      </NextIntlClientProvider>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("pending", { n: cartas.length })}</p>
        {cartas.length === 0 ? (
          <EstadoVacio icono={Inbox} titulo={t("emptyTitle")} />
        ) : (
          <ListaCartas
            cartas={cartas}
            estudiantes={estudiantes}
            buzonConfigurado={buzonConfigurado}
          />
        )}
      </section>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("delivery.sectionTitle", { n: enviadas.length })}</p>
        {enviadas.length === 0 ? (
          <EstadoVacio icono={Send} titulo={t("delivery.empty")} />
        ) : (
          <CartasEnviadas cartas={enviadas} buzonConfigurado={buzonConfigurado} />
        )}
      </section>

      <section className="space-y-3">
        <p className="texto-titulo-seccion">{t("bySponsor", { mes })}</p>
        {porPatrocinador.length === 0 ? (
          <EstadoVacio icono={Mail} titulo={t("noSponsors")} />
        ) : (
          <ResumenPorPatrocinador filas={porPatrocinador} />
        )}
      </section>
    </div>
  );
}
