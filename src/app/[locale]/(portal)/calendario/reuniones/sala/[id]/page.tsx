import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SalaNativa } from "@/components/reuniones/sala-nativa";
import { mensajesCliente } from "@/i18n/mensajes-cliente";
import { requerirUsuario } from "@/lib/auth";
import { fechaLarga } from "@/lib/fechas";
import { usuarioTienePermiso } from "@/lib/rbac";
import { MAXIMO_SALA_NATIVA } from "@/lib/reuniones";
import { puedeEntrar, reunionDeSala } from "@/server/reuniones/sala";
import { servidoresIce } from "@/server/reuniones/turn";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "salaNativa" });

  return { title: t("titulo") };
}

/**
 * Sala nativa de una reunión (0213). La puerta es la MISMA regla que el canal de Realtime (`puede_entrar_sala`):
 * organizador o convocado, también el estudiante por su cuenta. No se exige `reuniones.leer` porque el estudiante
 * convocado puede no tenerlo.
 */
export default async function PaginaSalaNativa({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const usuario = await requerirUsuario();
  const { locale, id } = await params;

  const reunion = await reunionDeSala(id, usuario);

  if (!reunion || reunion.plataforma !== "nativa" || reunion.estado === "cancelada" || !(await puedeEntrar(id, usuario.id))) notFound();

  const [mensajes, ice] = await Promise.all([mensajesCliente(["salaNativa"]), servidoresIce()]);

  return (
    <NextIntlClientProvider messages={mensajes}>
      <SalaNativa
        reunionId={reunion.id}
        titulo={reunion.titulo}
        horario={`${fechaLarga(reunion.fecha, locale === "en" ? "en" : "es")} · ${reunion.hora_inicio}–${reunion.hora_fin}`}
        yo={{ id: usuario.id, nombre: usuario.nombre }}
        servidoresIce={ice}
        maximo={MAXIMO_SALA_NATIVA}
        dirige={reunion.dirige}
        puedeNotas={usuarioTienePermiso(usuario, "ia.usar")}
      />
    </NextIntlClientProvider>
  );
}
