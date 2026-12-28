import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { CabeceraAcceso } from "@/components/auth/cabecera-acceso";
import { VerificarSegundoPaso } from "@/components/auth/segundo-paso";
import { Button } from "@/components/ui/button";
import { LogOut } from "@/components/ui/icon";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { redirigir } from "@/i18n/navigation";
import { obtenerUsuarioActual } from "@/lib/auth";
import { exigeSegundoPaso, obligaSegundoPaso } from "@/lib/segundo-paso";
import { cerrarSesion } from "@/server/auth/acciones";
import { metodoDe, sesionVerificada } from "@/server/auth/segundo-paso";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "segundoPaso" });

  return { title: t("titulo") };
}

/**
 * Segundo paso al entrar (owner, developer, contabilidad). Usa `obtenerUsuarioActual` y no `requerirUsuario`:
 * esta pantalla es justo la puerta que `requerirUsuario` exige. Sin sesión → login; sin método → configurarlo;
 * ya verificado o sin obligación → al inicio.
 */
export default async function PaginaVerificacion({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const usuario = await obtenerUsuarioActual();

  if (!usuario) redirigir("/login", locale);
  if (!exigeSegundoPaso(usuario.rolReal)) redirigir("/inicio", locale);

  const metodo = await metodoDe(usuario.realId);

  // Sin método no hay nada que verificar: el contable y los dueños tienen que activarlo ya; para el developer es voluntario (Mi perfil).
  if (!metodo) redirigir(obligaSegundoPaso(usuario.rolReal) ? "/verificacion/configurar" : "/inicio", locale);
  if (await sesionVerificada(usuario.realId)) redirigir("/inicio", locale);

  const [t, mensajes] = await Promise.all([getTranslations({ locale, namespace: "segundoPaso" }), mensajesCliente(["segundoPaso"])]);

  return (
    <div className="space-y-6">
      <CabeceraAcceso titulo={t("titulo")} subtitulo={metodo === "correo" ? t("subtituloCorreo") : t("subtituloApp")} />
      <NextIntlClientProvider messages={mensajes}>
        <VerificarSegundoPaso metodo={metodo} />
      </NextIntlClientProvider>
      {/* Para entrar con otra cuenta: la app de escritorio no tiene «Volver al inicio» ni botón de atrás. */}
      <form action={cerrarSesion}>
        <Button type="submit" variant="ghost" className="w-full">
          <LogOut />
          {t("salir")}
        </Button>
      </form>
    </div>
  );
}
