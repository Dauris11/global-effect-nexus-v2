import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { ConfirmarAsistencia } from "@/components/bienestar/confirmar-asistencia";
import { mensajesPublicos } from "@/i18n/mensajes-cliente";
import { redirect } from "@/i18n/navigation";
import { requerirBeneficiosBeca, usuarioVerificado } from "@/lib/auth";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "servicioMensual.lista" });

  return { title: t("titulo"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/**
 * A donde lleva el QR de la reunión mensual. Va fuera del armazón del portal para poder mandar a iniciar sesión y
 * VOLVER aquí: el armazón manda al acceso sin recordar de dónde venía, y el estudiante perdería el código.
 */
export default async function PaginaMarcarAsistencia({ params }: { params: Promise<{ locale: string; mes: string; codigo: string }> }) {
  const { locale, mes, codigo } = await params;

  if (!(await usuarioVerificado())) redirect({ href: `/login?next=${encodeURIComponent(`/asistencia/${mes}/${codigo}`)}`, locale });
  const usuario = await requerirBeneficiosBeca();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <NextIntlClientProvider messages={await mensajesPublicos(["servicioMensual"])}>
        <ConfirmarAsistencia mes={mes} codigo={codigo} nombre={usuario.nombre} />
      </NextIntlClientProvider>
    </main>
  );
}
