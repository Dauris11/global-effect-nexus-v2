import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SalaEspera } from "@/components/reuniones/sala-espera";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { redirect } from "@/i18n/navigation";
import { requerirUsuario } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { estadoDeEspera, reunionPorEnlace } from "@/server/reuniones/invitados";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "salaNativa" });

  return { title: t("titulo") };
}

/** El enlace compartido, con cuenta: el convocado pasa directo a la sala y los demás piden entrar con su nombre. */
export default async function PaginaEntrarConCuenta({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const usuario = await requerirUsuario();
  const { locale, token } = await params;
  const reunion = await reunionPorEnlace(token);

  if (!reunion) notFound();
  const estado = await estadoDeEspera(reunion.id, usuario);

  if (estado === "convocado") return redirect({ href: `/calendario/reuniones/sala/${reunion.id}`, locale });

  return (
    <NextIntlClientProvider messages={await mensajesCliente(["salaNativa"])}>
      <div className="py-6">
        <SalaEspera
          token={token}
          reunionId={reunion.id}
          titulo={reunion.titulo}
          horario={`${fechaLarga(reunion.fecha, locale === "en" ? "en" : "es")} · ${reunion.hora_inicio}–${reunion.hora_fin}`}
          organizador={reunion.organizador_nombre}
          nombre={usuario.nombre}
          estadoInicial={estado}
        />
      </div>
    </NextIntlClientProvider>
  );
}
