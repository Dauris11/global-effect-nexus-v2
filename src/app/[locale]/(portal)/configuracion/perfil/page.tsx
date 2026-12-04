import type { Metadata } from "next";
import { Mail, Palette, ShieldCheck, User } from "@/components/ui/icon";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/app/page-header";
import { FormularioPerfil } from "@/components/perfil/formulario-perfil";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { Link } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";
import { exigeSegundoPaso } from "@/lib/segundo-paso";
import { metodoDe } from "@/server/auth/segundo-paso";
import { BannerDosPasos } from "@/components/perfil/banner-dos-pasos";
import { SeguridadDosPasos } from "@/components/perfil/seguridad-dos-pasos";
import { consultarUna } from "@/lib/db";
import { urlDeAvatar } from "@/lib/supabase/almacen";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "profile" });

  return { title: t("title") };
}

/**
 * Mi perfil dentro de Configuración. Cualquier rol, y solo su propia cuenta.
 */
export default async function PaginaConfiguracionPerfil({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const usuario = await requerirUsuario();

  const [t, tRoles, tSettings, fila, mensajes] = await Promise.all([
    getTranslations({ locale, namespace: "profile" }),
    getTranslations({ locale, namespace: "roles" }),
    getTranslations({ locale, namespace: "settings" }),
    consultarUna<{ descripcion: string | null; foto_url: string | null }>(
      "SELECT descripcion, foto_url FROM usuario WHERE id = $1",
      [usuario.id],
    ),
    mensajesCliente(["profile"]),
  ]);

  const rolTraducido = tRoles(usuario.rol);
  const avatarUrl = urlDeAvatar(fila?.foto_url ?? null);

  const [metodoSegundoPaso, mensajesSeguridad] = await Promise.all([metodoDe(usuario.realId), mensajesCliente(["segundoPaso"])]);

  return (
    <div className="animate-entrada space-y-6 pb-10">
      <PageHeader title={t("title")} />
      {exigeSegundoPaso(usuario.rolReal) && !metodoSegundoPaso && (
        <NextIntlClientProvider messages={mensajesSeguridad}>
          <BannerDosPasos />
        </NextIntlClientProvider>
      )}

      <header className="flex items-center gap-4 rounded-card border border-linea bg-card p-5">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-2xl font-semibold text-tinta ring-1 ring-linea">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt={usuario.nombre} className="size-full object-cover" />
          ) : (
            <span>{usuario.nombre.trim().charAt(0).toUpperCase()}</span>
          )}
        </div>

        <div className="min-w-0 space-y-1">
          <h2 className="truncate text-lg font-semibold tracking-tight text-tinta">
            {usuario.nombre}
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <Badge variant="marca">
              <ShieldCheck />
              {rolTraducido}
            </Badge>
            <span className="truncate text-sm text-tinta-2">{usuario.email}</span>
          </div>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <Card className="overflow-hidden rounded-card border-linea shadow-sm">
            <CardHeader className="border-b border-linea bg-muted/40 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-tinta">
                <User className="size-4 text-marca-700" />
                {t("title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <NextIntlClientProvider messages={mensajes}>
                <FormularioPerfil
                  nombre={usuario.nombre}
                  descripcion={fila?.descripcion ?? null}
                  idioma={usuario.idioma}
                  fotoActual={avatarUrl}
                />
              </NextIntlClientProvider>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 md:col-span-1">
          <Card className="rounded-card border-linea">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold text-tinta">
                {t("readOnly")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="texto-meta flex items-center gap-1.5">
                  <Mail className="size-4" aria-hidden />
                  {t("emailLabel")}
                </p>
                <p className="truncate font-medium text-tinta">{usuario.email}</p>
              </div>
              <div>
                <p className="texto-meta">{t("roleLabel")}</p>
                <p className="font-medium text-tinta">{rolTraducido}</p>
              </div>
            </CardContent>
          </Card>

          {/* Solo los roles con verificación en dos pasos (owner, developer, contabilidad). */}
          {exigeSegundoPaso(usuario.rolReal) && (
            <NextIntlClientProvider messages={mensajesSeguridad}>
              <div id="seguridad" className="scroll-mt-20">
                <SeguridadDosPasos metodo={metodoSegundoPaso} />
              </div>
            </NextIntlClientProvider>
          )}

          <Card className="rounded-card border-linea">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-tinta">
                <Palette className="size-4 text-marca-500" aria-hidden />
                {t("appearance.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-tinta-2">{t("appearance.description")}</p>
              <Link
                href="/configuracion/apariencia"
                className="inline-flex text-sm font-medium text-marca-700 hover:underline"
              >
                {tSettings("open")} →
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
