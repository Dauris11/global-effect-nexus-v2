import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { CabeceraAcceso } from "@/components/auth/cabecera-acceso";
import { DatosDelRegistro, EntrarConGoogle, OtraCuenta } from "@/components/auth/registro-grupo";
import { StatusBadge } from "@/components/app/status-badge";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { redirigir } from "@/i18n/navigation";
import { obtenerUsuarioActual } from "@/lib/auth";
import { PORTAL_POR_ROL } from "@/lib/rbac";
import { motivoSinAcceso } from "@/server/auth/sin-acceso";
import { grupoDelEnlace, solicitudDeIdentidad } from "@/server/registro/consultas";
import { identidadDeGoogle } from "@/server/registro/identidad";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "registroGrupo" });

  // La dirección lleva la llave del grupo: que no viaje a Google ni a otro sitio como procedencia.
  return { title: t("titulo"), referrer: "no-referrer" };
}

/**
 * Registro de un grupo (0245): Google, nombre completo y cédula. Quien ya tiene cuenta va a su portal; quien se registró
 * ve que falta la aprobación. Nada de lo que dice depende de si el portal ya conoce esa cédula.
 */
export default async function PaginaRegistroGrupo({ params }: { params: Promise<{ locale: string; token: string }> }) {
  // Los formularios son de cliente y sus textos no van en el armazón: se mandan aquí.
  return <NextIntlClientProvider messages={await mensajesCliente(["registroGrupo"])}>{await contenido(await params)}</NextIntlClientProvider>;
}

async function contenido({ locale, token }: { locale: string; token: string }) {
  const usuario = await obtenerUsuarioActual();

  if (usuario) redirigir(PORTAL_POR_ROL[usuario.rol], locale);

  const [t, ta, grupo, quien] = await Promise.all([
    getTranslations({ locale, namespace: "registroGrupo" }),
    getTranslations({ locale, namespace: "auth" }),
    grupoDelEnlace(token),
    identidadDeGoogle(),
  ]);
  const solicitud = quien ? await solicitudDeIdentidad(quien.id) : null;

  if (quien && solicitud?.estado === "pendiente") {
    return (
      <div className="space-y-4">
        <CabeceraAcceso titulo={t("enviadoTitulo")} subtitulo={t("enviadoTexto")} />
        <StatusBadge status="pendiente" label={t("porAprobar")} />
        <dl className="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-tinta">
          <dt className="text-tinta-2">{t("nombre")}</dt>
          <dd>{solicitud.nombre}</dd>
          <dt className="text-tinta-2">{t("cedula")}</dt>
          <dd className="tabular-nums">{solicitud.cedula}</dd>
          <dt className="text-tinta-2">{t("grupoEtiqueta")}</dt>
          <dd>{solicitud.grupo}</dd>
        </dl>
        {grupo && (
          <details>
            <summary className="text-label cursor-pointer font-semibold text-marca-700">{t("corregir")}</summary>
            <DatosDelRegistro token={token} correo={quien.email} previo={solicitud} />
          </details>
        )}
        {!grupo && <OtraCuenta token={token} correo={quien.email} />}
      </div>
    );
  }

  if (!grupo) return <CabeceraAcceso titulo={t("noValidoTitulo")} subtitulo={t("noValidoTexto")} />;

  if (!quien) {
    return (
      <div>
        <CabeceraAcceso titulo={t("tituloGrupo", { n: grupo })} subtitulo={t("subtitulo")} />
        <EntrarConGoogle token={token} />
      </div>
    );
  }

  const motivo = await motivoSinAcceso(quien.id);

  // Tuvo cuenta y está desactivada: registrarse otra vez no es la forma de recuperarla.
  if (motivo === "inactive" || motivo === "suspended") {
    return (
      <div className="space-y-4">
        <CabeceraAcceso titulo={t("tituloGrupo", { n: grupo })} subtitulo={ta(motivo)} />
        <OtraCuenta token={token} correo={quien.email} />
      </div>
    );
  }

  return (
    <div>
      <CabeceraAcceso titulo={t("tituloGrupo", { n: grupo })} subtitulo={t(solicitud?.estado === "rechazada" ? "rechazado" : "datosTexto")} />
      <DatosDelRegistro token={token} correo={quien.email} previo={solicitud} />
    </div>
  );
}
