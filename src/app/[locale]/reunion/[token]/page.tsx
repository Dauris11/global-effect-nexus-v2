import type { Metadata } from "next";
import Image from "next/image";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SalaEspera } from "@/components/reuniones/sala-espera";
import { SalaNativa } from "@/components/reuniones/sala-nativa";
import { mensajesPublicos } from "@/i18n/mensajes-cliente";
import { redirect } from "@/i18n/navigation";
import { usuarioVerificado } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { MAXIMO_SALA_NATIVA, MAXIMO_SIN_SERVIDOR } from "@/lib/reuniones";
import { invitadoDeCookie, quienEstaEnSala, reunionPorEnlace } from "@/server/reuniones/invitados";
import { sfuConfigurado } from "@/server/reuniones/sfu";
import { servidoresIce } from "@/server/reuniones/turn";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "salaNativa" });

  // El enlace es la llave de la antesala: ni buscadores ni la cabecera Referer deben llevárselo.
  return { title: t("titulo"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/**
 * El enlace compartido de una reunión (0223). Es pública: quien no tiene cuenta pide entrar con su nombre y, admitido,
 * ve la sala aquí mismo, sin nada del portal alrededor. Quien ya tiene sesión pasa a la antesala del portal.
 */
export default async function PaginaEnlaceReunion({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  const [t, reunion, mensajes] = await Promise.all([getTranslations({ locale, namespace: "salaNativa" }), reunionPorEnlace(token), mensajesPublicos(["salaNativa", "llamadas"])]);

  if (reunion && (await usuarioVerificado())) redirect({ href: `/calendario/reuniones/entrar/${token}`, locale });
  const horario = reunion && `${fechaLarga(reunion.fecha, locale === "en" ? "en" : "es")} · ${reunion.hora_inicio}–${reunion.hora_fin}`;
  const quien = reunion && (await quienEstaEnSala(reunion.id));
  const conServidor = sfuConfigurado();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-linea bg-card px-4 py-3 md:px-6">
        <Image src="/logo.webp" alt="" width={720} height={157} priority className="logo-claro h-8 w-auto" />
        <Image src="/logo-dark.webp" alt="" width={720} height={157} priority className="logo-oscuro h-8 w-auto" />
      </header>
      <NextIntlClientProvider messages={mensajes}>
        {!reunion || !horario ? (
          <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-2 px-4 py-10 text-center">
            <h1 className="text-page font-semibold text-tinta">{t("espera.enlaceNoVale")}</h1>
            <p className="text-body text-tinta-2">{t("espera.enlaceNoValeAyuda")}</p>
          </main>
        ) : quien?.tipo === "invitado" ? (
          <main className="px-3 md:px-6">
            <SalaNativa
              reunionId={reunion.id}
              titulo={reunion.titulo}
              horario={horario}
              yo={{ id: quien.invitado.id, nombre: quien.invitado.nombre }}
              servidoresIce={await servidoresIce()}
              maximo={conServidor ? MAXIMO_SALA_NATIVA : MAXIMO_SIN_SERVIDOR}
              conServidor={conServidor}
              clase={null}
              dirige={false}
              admite={false}
              puedeGrabar={false}
              puedeNotas={false}
              invitado
            />
          </main>
        ) : (
          <main className="flex flex-1 items-center px-4 py-8">
            <SalaEspera token={token} reunionId={reunion.id} titulo={reunion.titulo} horario={horario} organizador={reunion.organizador_nombre} nombre={null} estadoInicial={(await invitadoDeCookie(reunion.id))?.estado ?? null} />
          </main>
        )}
      </NextIntlClientProvider>
    </div>
  );
}
