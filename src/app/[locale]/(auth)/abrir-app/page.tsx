import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AbrirApp } from "@/components/auth/abrir-app";
import { CabeceraAcceso } from "@/components/auth/cabecera-acceso";
import { enlaceDeVuelta } from "@/lib/app-escritorio";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth.abrirApp" });

  return { title: t("titulo"), referrer: "no-referrer" };
}

/**
 * Parada en el navegador al entrar con Google desde la app de escritorio: devuelve a la persona a la app. Aquí no se abre
 * ninguna sesión (es de la app), por eso no hay puerta.
 */
export default async function PaginaAbrirApp({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ code?: string | string[]; next?: string | string[] }>;
}) {
  const { locale } = await params;
  const { code, next } = await searchParams;
  const t = await getTranslations({ locale, namespace: "auth.abrirApp" });
  const codigo = typeof code === "string" ? code : undefined;

  return (
    <div>
      <CabeceraAcceso titulo={t("titulo")} subtitulo={t(codigo ? "listo" : "fallo")} />
      <AbrirApp enlace={enlaceDeVuelta(codigo, typeof next === "string" ? next : undefined)} />
    </div>
  );
}
